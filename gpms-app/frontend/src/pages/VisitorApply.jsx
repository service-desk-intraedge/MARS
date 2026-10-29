import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, ShieldAlert, HardHat, CheckSquare } from 'lucide-react'
import { api } from '../api.js'
import { Badge, Button, Card, Field, Input, Select, Textarea } from '../components/ui.jsx'
import { CameraCapture } from '../components/CameraCapture.jsx'

const QUESTIONS = [
  ['skinDisease', 'Any infectious SKIN diseases (wounds, boils etc.)?'],
  ['eyeDisease', 'Any infectious EYE diseases?'],
  ['respiratoryDisease', 'Any infectious RESPIRATORY diseases (cold, cough, flu)?'],
  ['allergies', 'Any allergies?'],
  ['typhoidHistory', 'Suffered from Typhoid / Paratyphoid fever?'],
]

const SHOE_SIZES = ['5', '6', '7', '8', '9', '10', '11', '12']

const PPE_ITEMS = [
  { key: 'safetyShoes', label: 'Safety Shoes' },
  { key: 'safetyHelmet', label: 'Safety Helmet' },
  { key: 'safetyGoggles', label: 'Safety Goggles / Glasses' },
  { key: 'highVisVest', label: 'High-Visibility Safety Vest' },
  { key: 'earPlugs', label: 'Ear Protection / Ear Plugs' },
  { key: 'hairNet', label: 'Hair Net / Beard Cover (GMP)' },
]

const FACTORY_CHECKLIST = [
  { key: 'escortRequired', label: 'Visitor must be escorted by MARS host at all times inside production areas' },
  { key: 'noLooseJewelry', label: 'No loose jewelry, watches, rings, or loose items allowed in factory' },
  { key: 'noPhotography', label: 'No photography or recording without special authorization' },
  { key: 'designatedWalkways', label: 'Walk only along designated pedestrian walkways and adhere to plant speed limits' },
  { key: 'emergencyEvac', label: 'In case of alarm, follow host immediately to the designated assembly point' },
]

const blank = {
  name: '',
  contactNo: '',
  comingFrom: '',
  hostName: '',
  purpose: 'General Visit',
  customPurpose: '',
  shoeSize: '8',
  ppe: {
    safetyShoes: true,
    safetyHelmet: true,
    safetyGoggles: true,
    highVisVest: true,
    earPlugs: false,
    hairNet: true,
  },
  checklist: {
    escortRequired: false,
    noLooseJewelry: false,
    noPhotography: false,
    designatedWalkways: false,
    emergencyEvac: false,
  },
  laptopDetails: '',
  photo: '',
  health: Object.fromEntries(QUESTIONS.map(([k]) => [k, null])),
  details: '',
  gmpAcknowledged: false,
  signatureName: '',
}

// Public screen: visitors reach it by scanning the QR code at the gate. No login.
export default function VisitorApply() {
  const [step, setStep] = useState(1) // Step 1: Details & Health, Step 2: Safety Video & Declaration
  const [f, setF] = useState(blank)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [pass, setPass] = useState(null) // { passNo, accessToken, status }
  const [returningVisitor, setReturningVisitor] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)

  // Video induction tracking (restarts and locks on page reload)
  const videoRef = useRef(null)
  const [videoWatched, setVideoWatched] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0) // 0 to 100%
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const maxTimeWatchedRef = useRef(0)

  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const anyYes = QUESTIONS.some(([k]) => f.health[k] === true)

  // Auto-detect repeat visitor when 10-digit mobile number is entered
  useEffect(() => {
    if (!/^\d{10}$/.test(f.contactNo)) {
      setReturningVisitor(false)
      return
    }
    let cancelled = false
    const checkRepeatVisitor = async () => {
      setLookingUp(true)
      try {
        const res = await api.get(`/public/lookup?contactNo=${encodeURIComponent(f.contactNo)}`)
        if (cancelled) return
        if (res.found) {
          setReturningVisitor(true)
          setF((prev) => ({
            ...prev,
            name: res.name || prev.name,
            comingFrom: res.comingFrom || prev.comingFrom,
            photo: res.photo || prev.photo,
          }))
        } else {
          setReturningVisitor(false)
        }
      } catch {
        /* ignore lookup failures gracefully */
      } finally {
        if (!cancelled) setLookingUp(false)
      }
    }
    checkRepeatVisitor()
    return () => {
      cancelled = true
    }
  }, [f.contactNo])

  // Poll for the host's decision so the visitor can wait at the desk.
  useEffect(() => {
    if (!pass || pass.status !== 'Pending') return
    const t = setInterval(async () => {
      try {
        const s = await api.get(`/public/visitors/${pass.accessToken}`)
        if (s.status !== 'Pending') setPass((p) => ({ ...p, ...s }))
      } catch {
        /* keep polling */
      }
    }, 10_000)
    return () => clearInterval(t)
  }, [pass])

  // Prevent seeking forward in the induction video
  const handleTimeUpdate = () => {
    const v = videoRef.current
    if (!v) return
    setCurrentTime(v.currentTime)
    if (v.duration) {
      setDuration(v.duration)
      setVideoProgress(Math.min(100, Math.round((v.currentTime / v.duration) * 100)))
    }
    // Restrict skipping ahead
    if (v.currentTime > maxTimeWatchedRef.current + 1.5) {
      v.currentTime = maxTimeWatchedRef.current
    } else {
      maxTimeWatchedRef.current = Math.max(maxTimeWatchedRef.current, v.currentTime)
    }
  }

  const handleVideoEnded = () => {
    setVideoWatched(true)
    setVideoProgress(100)
  }

  const handleSeeking = () => {
    const v = videoRef.current
    if (!v) return
    if (v.currentTime > maxTimeWatchedRef.current) {
      v.currentTime = maxTimeWatchedRef.current
    }
  }

  const validateStep1 = () => {
    const er = {}
    if (!f.name.trim()) er.name = 'Required'
    if (!/^\d{10}$/.test(f.contactNo)) er.contactNo = 'Enter a 10-digit mobile number'
    if (!f.comingFrom.trim()) er.comingFrom = 'Required'
    if (!f.hostName.trim()) er.hostName = 'Required'
    if (!f.photo) er.photo = 'Photo of visitor is required'
    if (f.purpose === 'Factory Visit') {
      if (!f.shoeSize) er.shoeSize = 'Please specify safety shoe size'
      const unacknowledged = FACTORY_CHECKLIST.filter((item) => !f.checklist[item.key])
      if (unacknowledged.length > 0) {
        er.checklist = 'All safety and GMP checklist points must be confirmed for factory entry'
      }
    }
    QUESTIONS.forEach(([k]) => f.health[k] === null && (er[`health.${k}`] = 'Please answer'))
    if (anyYes && !f.details.trim()) er['health.details'] = 'Please give brief details'
    setErrors(er)
    return Object.keys(er).length === 0
  }

  const goToNextPage = (e) => {
    e.preventDefault()
    if (validateStep1()) {
      setStep(2)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!videoWatched) {
      setErrors((prev) => ({ ...prev, video: 'Please watch the complete safety induction video before submitting.' }))
      return
    }
    const er = {}
    if (!f.gmpAcknowledged) er.gmpAcknowledged = 'You must accept the GMP guidelines'
    if (!f.signatureName.trim()) er.signatureName = 'Type your full name as signature'
    else if (f.signatureName.trim().toLowerCase() !== f.name.trim().toLowerCase()) {
      er.signatureName = `Signature must match your full name: "${f.name.trim()}"`
    }
    setErrors(er)
    if (Object.keys(er).length) return
    setBusy(true)
    try {
      const fullPurpose = f.purpose === 'Factory Visit' 
        ? (f.customPurpose?.trim() ? `Factory Visit - ${f.customPurpose.trim()}` : 'Factory Visit')
        : (f.customPurpose?.trim() ? `General Visit - ${f.customPurpose.trim()}` : 'General Visit')

      const res = await api.post('/public/visitors', {
        name: f.name,
        contactNo: f.contactNo,
        comingFrom: f.comingFrom,
        hostName: f.hostName,
        purpose: fullPurpose,
        visitType: f.purpose,
        shoeSize: f.purpose === 'Factory Visit' ? f.shoeSize : null,
        ppeRequirements: f.purpose === 'Factory Visit' ? f.ppe : null,
        safetyChecklist: f.purpose === 'Factory Visit' ? f.checklist : null,
        laptopDetails: f.laptopDetails || null,
        photo: f.photo || null,
        health: { ...f.health, details: f.details || null },
        gmpAcknowledged: true,
        signatureName: f.signatureName,
      })
      setPass(res)
    } catch (err) {
      setErrors({ ...err.fields, _: err.message })
    } finally {
      setBusy(false)
    }
  }

  const fmtSec = (sec) => {
    const s = Math.floor(sec || 0)
    const m = Math.floor(s / 60)
    const rem = s % 60
    return `${m}:${rem < 10 ? '0' : ''}${rem}`
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center gap-3">
          <img src="https://www.mars.com/themes/custom/mars_acss/assets/images/logo-main.svg" alt="MARS" className="h-8" />
          <div>
            <div className="font-bold text-slate-900">MARS — Visitor Gate Pass</div>
            <div className="text-xs text-slate-500">Visitor entry & Health Declaration (FORM-1839)</div>
          </div>
          <Link to="/login" className="ml-auto text-sm text-brand-600 hover:underline">Staff login</Link>
        </div>

        {/* Wizard Progress Indicator */}
        {!pass && (
          <div className="mb-6 flex items-center justify-between rounded-xl bg-white border border-slate-200 px-5 py-3 shadow-sm">
            <div className="flex items-center gap-3">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${step === 1 ? 'bg-brand-600 text-white' : 'bg-emerald-600 text-white'}`}>
                {step > 1 ? '✓' : '1'}
              </span>
              <span className={`text-sm font-medium ${step === 1 ? 'text-slate-900 font-semibold' : 'text-slate-600'}`}>
                1. Details & Health Form
              </span>
            </div>
            <div className="h-0.5 w-12 bg-slate-200 sm:w-20" />
            <div className="flex items-center gap-3">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${step === 2 ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                2
              </span>
              <span className={`text-sm font-medium ${step === 2 ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                2. Safety Induction & Declaration
              </span>
            </div>
          </div>
        )}

        {pass ? (
          <Card>
            <div className="py-6 text-center">
              {pass.status === 'Rejected' ? <ShieldAlert className="mx-auto text-rose-500" size={44} /> : pass.status === 'Approved' ? <CheckCircle2 className="mx-auto text-emerald-500" size={44} /> : <Clock className="mx-auto text-amber-500" size={44} />}
              <h2 className="mt-3 text-xl font-bold text-slate-900">Request {pass.passNo}</h2>
              <div className="mt-2"><Badge>{pass.status}</Badge></div>
              <p className="mx-auto mt-3 max-w-sm text-sm text-slate-500">
                {pass.status === 'Pending' && `Your request has been sent to ${f.hostName}. Please wait at the security desk — this page updates automatically.`}
                {pass.status === 'Approved' && 'You are approved. Show this screen to the security officer to collect your visitor badge.'}
                {pass.status === 'Rejected' && 'Your entry request was not approved. Please contact your host.'}
              </p>
              {anyYes && pass.status === 'Pending' && <p className="mx-auto mt-3 max-w-sm rounded-lg bg-amber-50 p-3 text-xs text-amber-700">You declared a health condition. Security will inform P&O before a decision is made.</p>}
              <Button tone="secondary" className="mt-6" onClick={() => { setPass(null); setF(blank); setStep(1); setVideoWatched(false); maxTimeWatchedRef.current = 0 }}>New request</Button>
            </div>
          </Card>
        ) : step === 1 ? (
          <form onSubmit={goToNextPage} className="space-y-5" noValidate>
            <Card title="Visitor Details">
              {returningVisitor && (
                <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>
                    <strong>Returning visitor recognized!</strong> We have retrieved your verified photo and profile from previous visits. You do not need to take a new picture.
                  </span>
                </div>
              )}
              {lookingUp && (
                <div className="mb-4 text-xs text-slate-500 italic">
                  Checking for returning visitor profile...
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" required error={errors.name}><Input autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Contact No." required error={errors.contactNo}><Input inputMode="numeric" autoComplete="tel" value={f.contactNo} onChange={(e) => set('contactNo', e.target.value.replace(/\D/g, '').slice(0, 10))} /></Field>
                <Field label="Coming From (Company)" required error={errors.comingFrom}><Input autoComplete="organization" value={f.comingFrom} onChange={(e) => set('comingFrom', e.target.value)} /></Field>
                <Field label="Whom to Meet" required error={errors.hostName} hint="Full name of the MARS employee"><Input value={f.hostName} onChange={(e) => set('hostName', e.target.value)} /></Field>
                <Field label="Purpose of Visit" required error={errors.purpose}>
                  <Select
                    value={f.purpose}
                    onChange={(e) => set('purpose', e.target.value)}
                    options={[
                      { value: 'General Visit', label: 'General Visit' },
                      { value: 'Factory Visit', label: 'Factory Visit' },
                    ]}
                  />
                </Field>
                <Field label="Specific Purpose / Notes" hint="Optional meeting details">
                  <Input
                    placeholder={f.purpose === 'Factory Visit' ? 'e.g. Line Inspection, Machine Maintenance' : 'e.g. Official Meeting, Discussion'}
                    value={f.customPurpose}
                    onChange={(e) => set('customPurpose', e.target.value)}
                  />
                </Field>
                <Field label="Laptop (make / serial no.)" hint="Leave blank if none"><Input value={f.laptopDetails} onChange={(e) => set('laptopDetails', e.target.value)} /></Field>
              </div>

              {/* Conditional Factory Visit Section: PPE & Checklist */}
              {f.purpose === 'Factory Visit' && (
                <div className="mt-5 rounded-2xl border-2 border-brand-200 bg-linear-to-br from-brand-50/50 via-white to-amber-50/30 p-5 shadow-xs">
                  <div className="mb-4 flex items-center gap-2.5 border-b border-brand-100 pb-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-xs">
                      <HardHat size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Factory Visit Requirements & PPE Provisioning</h3>
                      <p className="text-xs text-slate-500">Specify visitor shoe size for safety footwear, select required PPE gear, and complete the plant safety checklist.</p>
                    </div>
                  </div>

                  <div className="grid gap-5 md:grid-cols-2">
                    {/* Shoe Size & PPE Section */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="mb-3">
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Visitor Safety Shoe Size <span className="text-rose-500">*</span>
                        </label>
                        <p className="text-xs text-slate-500 mb-2">Select UK/India shoe size so security can arrange safety shoes.</p>
                        <div className="grid grid-cols-4 gap-2">
                          {SHOE_SIZES.map((size) => (
                            <button
                              key={size}
                              type="button"
                              onClick={() => set('shoeSize', size)}
                              className={`rounded-lg py-2 text-center text-sm font-semibold transition-all ${
                                f.shoeSize === size
                                  ? 'bg-brand-600 text-white shadow-xs ring-2 ring-brand-500'
                                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              Size {size}
                            </button>
                          ))}
                        </div>
                        {errors.shoeSize && <p className="mt-1 text-xs text-rose-600">{errors.shoeSize}</p>}
                      </div>

                      <div className="border-t border-slate-100 pt-3">
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1">
                          Required PPE Gear for Visitor
                        </label>
                        <p className="text-xs text-slate-500 mb-2.5">Check the protective equipment required for this entry:</p>
                        <div className="space-y-2">
                          {PPE_ITEMS.map((item) => (
                            <label
                              key={item.key}
                              className="flex items-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-100/70 transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={!!f.ppe[item.key]}
                                onChange={(e) =>
                                  setF((s) => ({
                                    ...s,
                                    ppe: { ...s.ppe, [item.key]: e.target.checked },
                                  }))
                                }
                                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                              />
                              <span>{item.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Factory Checklist Section */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <CheckSquare size={16} className="text-brand-600" />
                          <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Factory Entry Safety Checklist <span className="text-rose-500">*</span>
                          </label>
                        </div>
                        <p className="text-xs text-slate-500 mb-2.5">Visitor must review and acknowledge all factory protocol requirements:</p>
                        <div className="space-y-2">
                          {FACTORY_CHECKLIST.map((item) => (
                            <label
                              key={item.key}
                              className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer transition-colors ${
                                f.checklist[item.key]
                                  ? 'border-emerald-200 bg-emerald-50/40 text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={!!f.checklist[item.key]}
                                onChange={(e) =>
                                  setF((s) => ({
                                    ...s,
                                    checklist: { ...s.checklist, [item.key]: e.target.checked },
                                  }))
                                }
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                              />
                              <span className="leading-snug">{item.label}</span>
                            </label>
                          ))}
                        </div>
                        {errors.checklist && (
                          <div className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-600 border border-rose-200">
                            {errors.checklist}
                          </div>
                        )}
                      </div>
                      <div className="mt-3 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 border border-amber-200 flex items-center gap-2">
                        <span>ℹ️</span>
                        <span>Safety shoes and selected PPE will be issued by security at the gate turnstile.</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div className="mt-4 border-t border-slate-100 pt-4">
                <CameraCapture
                  label={returningVisitor ? "Visitor Photo (Retrieved from Database — click retake if you want a new photo)" : "Visitor Photo"}
                  required
                  value={f.photo}
                  onChange={(val) => set('photo', val)}
                />
                {errors.photo && <p className="mt-1 text-xs text-rose-600 font-medium">{errors.photo}</p>}
              </div>
            </Card>

            <Card title="Health Declaration — FORM-1839">
              <div className="space-y-3">
                {QUESTIONS.map(([k, text], i) => (
                  <div key={k} className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
                    <div className="text-sm text-slate-700" id={`q-${k}`}>
                      Q{i + 1}. {text}
                      {errors[`health.${k}`] && <span className="ml-2 text-xs text-rose-600">{errors[`health.${k}`]}</span>}
                    </div>
                    <div className="flex gap-2" role="radiogroup" aria-labelledby={`q-${k}`}>
                      {[['No', false], ['Yes', true]].map(([label, val]) => (
                        <button
                          type="button"
                          role="radio"
                          aria-checked={f.health[k] === val}
                          key={label}
                          onClick={() => setF((s) => ({ ...s, health: { ...s.health, [k]: val } }))}
                          className={`rounded-lg px-4 py-1.5 text-sm font-medium ring-1 ${f.health[k] === val ? (val ? 'bg-rose-600 text-white ring-rose-600' : 'bg-emerald-600 text-white ring-emerald-600') : 'bg-white text-slate-600 ring-slate-300'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {anyYes && (
                  <Field label="Brief details" required error={errors['health.details']}>
                    <Textarea value={f.details} onChange={(e) => set('details', e.target.value)} />
                  </Field>
                )}
              </div>
            </Card>

            <Button type="submit" className="w-full py-3">
              Proceed to Safety Induction Video & Declaration →
            </Button>
          </form>
        ) : (
          /* STEP 2: Safety Video Induction & Final Declaration */
          <form onSubmit={submit} className="space-y-5" noValidate>
            <Card
              title="Site Safety & GMP Induction Video"
              subtitle="Watch the full safety briefing video to proceed. Fast-forwarding and skipping are restricted."
            >
              <div className="space-y-4">
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-black aspect-video flex items-center justify-center">
                  <video
                    ref={videoRef}
                    src="/safety_induction.mp4"
                    className="w-full h-full object-contain"
                    controls
                    controlsList="nodownload noplaybackrate"
                    disablePictureInPicture
                    onTimeUpdate={handleTimeUpdate}
                    onEnded={handleVideoEnded}
                    onSeeking={handleSeeking}
                  />
                </div>

                {/* Video Progress & Notification Bar */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      {videoWatched ? (
                        <span className="text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 size={15} /> Induction Video Completed
                        </span>
                      ) : (
                        <span className="text-amber-700 flex items-center gap-1">
                          <Clock size={15} /> Watch full video to unlock signature & declaration
                        </span>
                      )}
                    </span>
                    <span>{fmtSec(currentTime)} / {duration ? fmtSec(duration) : '--:--'} ({videoProgress}%)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${videoWatched ? 'bg-emerald-500' : 'bg-brand-600'}`}
                      style={{ width: `${videoProgress}%` }}
                    />
                  </div>
                  {!videoWatched && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Note: You must watch the entire video. Seeking or skipping ahead is disabled. Refreshing the page will restart induction.
                    </p>
                  )}
                </div>
                {errors.video && <p className="text-xs text-rose-600 font-semibold">{errors.video}</p>}
              </div>
            </Card>

            <Card
              title="Declaration & Signature"
              subtitle={!videoWatched ? "Complete the video above to enable declaration and signature." : "Please review and sign using your registered full name."}
            >
              <fieldset disabled={!videoWatched} className={!videoWatched ? 'opacity-50 cursor-not-allowed select-none' : ''}>
                <label className="flex items-start gap-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={f.gmpAcknowledged}
                    onChange={(e) => set('gmpAcknowledged', e.target.checked)}
                    disabled={!videoWatched}
                  />
                  <span>
                    I declare the information provided is true and complete, and I agree to strictly follow MARS Good Manufacturing Practice (GMP) guidelines and safety policies while on site.
                  </span>
                </label>
                {errors.gmpAcknowledged && <div className="mt-1 text-xs text-rose-600">{errors.gmpAcknowledged}</div>}

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Visitor Name</span>
                    <span className="text-xs font-bold text-slate-800 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
                      {f.name || '—'}
                    </span>
                  </div>
                  <Field
                    label="Visitor Signature (type full name)"
                    required
                    error={errors.signatureName}
                    hint={`Please type your name exactly as registered: "${f.name || ''}"`}
                  >
                    <Input
                      value={f.signatureName}
                      onChange={(e) => set('signatureName', e.target.value)}
                      placeholder={f.name ? `Type "${f.name}"` : 'Type full name'}
                      className="font-serif italic text-base"
                      disabled={!videoWatched}
                    />
                  </Field>
                </div>
              </fieldset>
            </Card>

            {errors._ && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{errors._}</div>}

            <div className="flex gap-3">
              <Button
                type="button"
                tone="secondary"
                onClick={() => { setStep(1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              >
                ← Back to Details & Health
              </Button>
              <Button
                type="submit"
                className="flex-1 py-3"
                disabled={busy || !videoWatched}
              >
                {busy ? 'Submitting…' : !videoWatched ? 'Complete Video Induction First' : 'Apply for Gate Pass'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
