import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  HardHat,
  CheckSquare,
  Building2,
  User,
  Phone,
  Laptop,
  AlertCircle,
  FileText,
  ChevronRight,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Info
} from 'lucide-react'
import { api } from '../api.js'
import { Badge, Button, Card, Field, Input, Select, Textarea } from '../components/ui.jsx'
import { CameraCapture } from '../components/CameraCapture.jsx'

const QUESTIONS = [
  ['skinDisease', 'Any infectious SKIN diseases (wounds, boils, cuts etc.)?'],
  ['eyeDisease', 'Any infectious EYE diseases (conjunctivitis etc.)?'],
  ['respiratoryDisease', 'Any infectious RESPIRATORY diseases (cold, cough, fever)?'],
  ['allergies', 'Any specific chemical or food allergies?'],
  ['typhoidHistory', 'Suffered from Typhoid / Paratyphoid fever recently?'],
]

const SHOE_SIZES = ['5', '6', '7', '8', '9', '10', '11', '12']

const PPE_ITEMS = [
  { key: 'safetyShoes', label: 'Safety Shoes' },
  { key: 'safetyHelmet', label: 'Safety Helmet' },
  { key: 'safetyGoggles', label: 'Safety Goggles / Glasses' },
  { key: 'highVisVest', label: 'High-Visibility Safety Vest' },
  { key: 'earPlugs', label: 'Ear Protection / Plugs' },
  { key: 'hairNet', label: 'Hair Net / Beard Cover (GMP)' },
]

const FACTORY_CHECKLIST = [
  { key: 'escortRequired', label: 'Visitor must be escorted by MARS host at all times inside production areas' },
  { key: 'noLooseJewelry', label: 'No loose jewelry, watches, rings, or loose items allowed in factory' },
  { key: 'noPhotography', label: 'No photography or recording without written authorization' },
  { key: 'designatedWalkways', label: 'Walk only along designated pedestrian walkways and adhere to plant safety markings' },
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

export default function VisitorApply() {
  const [step, setStep] = useState(1) // Step 1: Details & Health, Step 2: Safety Video & Declaration
  const [f, setF] = useState(blank)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [pass, setPass] = useState(null)
  const [returningVisitor, setReturningVisitor] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)

  // Video induction tracking
  const videoRef = useRef(null)
  const [videoWatched, setVideoWatched] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0)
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
        /* ignore lookup failures */
      } finally {
        if (!cancelled) setLookingUp(false)
      }
    }
    checkRepeatVisitor()
    return () => {
      cancelled = true
    }
  }, [f.contactNo])

  // Poll for the host's decision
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

  const handleTimeUpdate = () => {
    const v = videoRef.current
    if (!v) return
    setCurrentTime(v.currentTime)
    if (v.duration) {
      setDuration(v.duration)
      setVideoProgress(Math.min(100, Math.round((v.currentTime / v.duration) * 100)))
    }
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
    if (!f.name.trim()) er.name = 'Full name is required'
    if (!/^\d{10}$/.test(f.contactNo)) er.contactNo = 'Enter a valid 10-digit mobile number'
    if (!f.comingFrom.trim()) er.comingFrom = 'Company or organization name is required'
    if (!f.hostName.trim()) er.hostName = 'MARS employee contact is required'
    if (!f.photo) er.photo = 'Visitor photo is mandatory for gate entry'
    if (f.purpose === 'Factory Visit') {
      if (!f.shoeSize) er.shoeSize = 'Please specify safety shoe size'
      const unacknowledged = FACTORY_CHECKLIST.filter((item) => !f.checklist[item.key])
      if (unacknowledged.length > 0) {
        er.checklist = 'All safety and GMP checklist points must be confirmed for factory entry'
      }
    }
    QUESTIONS.forEach(([k]) => f.health[k] === null && (er[`health.${k}`] = 'Please select Yes or No'))
    if (anyYes && !f.details.trim()) er['health.details'] = 'Please provide details of your health condition'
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
    if (!f.gmpAcknowledged) er.gmpAcknowledged = 'You must accept the GMP and site safety guidelines'
    if (!f.signatureName.trim()) er.signatureName = 'Type your full name as signature'
    else if (f.signatureName.trim().toLowerCase() !== f.name.trim().toLowerCase()) {
      er.signatureName = `Signature must match your registered name: "${f.name.trim()}"`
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
    <div className="min-h-screen bg-slate-50/70 pb-12 w-full max-w-full overflow-x-hidden">
      {/* Top Corporate Nav Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white font-black text-sm tracking-tighter">
              MARS
            </div>
            <img
              src="https://www.mars.com/themes/custom/mars_acss/assets/images/logo-main.svg"
              alt="MARS"
              className="h-8 w-auto shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm sm:text-base truncate">Visitor Pass & E-Registration</span>
                <span className="font-bold text-slate-900 text-sm sm:text-base truncate">Visitor Gate Pass</span>
                <span className="hidden sm:inline-block rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 uppercase">
                  FORM-1839
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">MARS International India Pvt. Ltd. · Plant Security</p>
            </div>
          </div>
          <Link
            to="/login"
            className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-brand-600 transition"
          >
            Staff Login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-3 sm:px-6 pt-6">
        {/* Step Indicator Header */}
        {!pass && (
          <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              {/* Step 1 Pill */}
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs transition ${
                    step === 1 ? 'bg-brand-600 text-white shadow-xs' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {step > 1 ? '✓' : '1'}
                </div>
                <div className="leading-tight">
                  <div className="text-xs font-bold text-slate-900">Step 1</div>
                  <div className="text-[11px] text-slate-500 hidden sm:block">Visitor Profile & Health</div>
                </div>
              </div>

              {/* Progress Line */}
              <div className="mx-2 h-0.5 flex-1 max-w-[120px] bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${step === 2 ? 'w-full bg-emerald-500' : 'w-1/2 bg-brand-600'}`}
                />
              </div>

              {/* Step 2 Pill */}
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs transition ${
                    step === 2 ? 'bg-brand-600 text-white shadow-xs' : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  2
                </div>
                <div className="leading-tight">
                  <div className={`text-xs font-bold ${step === 2 ? 'text-slate-900' : 'text-slate-400'}`}>Step 2</div>
                  <div className="text-[11px] text-slate-400 hidden sm:block">Safety Briefing & Sign-off</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Screen After Submission */}
        {pass ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 text-center shadow-xs">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-2xs mb-4">
              {pass.status === 'Rejected' ? (
                <ShieldAlert className="h-8 w-8 text-rose-600" />
              ) : pass.status === 'Approved' ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              ) : (
                <Clock className="h-8 w-8 text-amber-500 animate-pulse" />
              )}
            </div>

            <div className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Visitor Request Reference
            </div>
            <h2 className="text-2xl font-black text-slate-900 font-mono tracking-tight sm:text-3xl">
              {pass.passNo}
            </h2>

            <div className="mt-3 flex justify-center">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                  pass.status === 'Approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : pass.status === 'Rejected'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${pass.status === 'Approved' ? 'bg-emerald-500' : pass.status === 'Rejected' ? 'bg-rose-500' : 'bg-amber-500'}`}></span>
                {pass.status === 'Pending' ? 'Awaiting Host Approval' : pass.status}
              </span>
            </div>

            <p className="mx-auto mt-4 max-w-md text-sm text-slate-600 leading-relaxed">
              {pass.status === 'Pending' && (
                <>
                  Your entry request has been forwarded to <strong>{f.hostName}</strong>. Please remain at the security desk — this status refreshes automatically once authorized.
                </>
              )}
              {pass.status === 'Approved' && (
                <>
                  Your visit has been approved! Please present this confirmation screen to the security officer at Gate 1 to receive your RFID visitor badge.
                </>
              )}
              {pass.status === 'Rejected' && (
                <>Your entry request could not be authorized at this time. Please contact your host directly for assistance.</>
              )}
            </p>

            {anyYes && pass.status === 'Pending' && (
              <div className="mx-auto mt-4 max-w-md rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5 text-left">
                <Info className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  Health condition declared: The security team will verify the FORM-1839 guidelines prior to issuing your visitor pass badge.
                </span>
              </div>
            )}

            <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row justify-center gap-3">
              <Button
                tone="secondary"
                onClick={() => {
                  setPass(null)
                  setF(blank)
                  setStep(1)
                  setVideoWatched(false)
                  maxTimeWatchedRef.current = 0
                }}
              >
                Submit Another Request
              </Button>
            </div>
          </div>
        ) : step === 1 ? (
          /* STEP 1: Details & Health Form */
          <form onSubmit={goToNextPage} className="space-y-6" noValidate>
            {/* Returning Visitor Notice */}
            {returningVisitor && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 shadow-2xs">
                <Sparkles className="h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <span className="font-bold">Returning visitor recognized!</span>
                  <p className="mt-0.5 text-emerald-800">
                    We retrieved your verified photo and company profile from previous visits. You can proceed without re-capturing your picture.
                  </p>
                </div>
              </div>
            )}

            {lookingUp && (
              <div className="text-xs text-slate-500 italic px-1 flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 animate-spin text-brand-600" />
                <span>Checking returning visitor database...</span>
              </div>
            )}

            {/* Visitor Personal & Visit Info Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">1. Visitor Identity & Purpose</h2>
                  <p className="text-xs text-slate-500">Enter your credentials and contact information</p>
                </div>
                <User className="h-5 w-5 text-slate-400" />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full Name" required error={errors.name}>
                  <Input
                    autoComplete="name"
                    placeholder="e.g. John Doe"
                    value={f.name}
                    onChange={(e) => set('name', e.target.value)}
                  />
                </Field>

                <Field label="Contact Mobile No." required error={errors.contactNo} hint="10-digit mobile number">
                  <Input
                    inputMode="numeric"
                    autoComplete="tel"
                    placeholder="e.g. 9876543210"
                    value={f.contactNo}
                    onChange={(e) => set('contactNo', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  />
                </Field>

                <Field label="Representing Organization / Company" required error={errors.comingFrom}>
                  <Input
                    autoComplete="organization"
                    placeholder="e.g. Acme Corp / Supplier Name"
                    value={f.comingFrom}
                    onChange={(e) => set('comingFrom', e.target.value)}
                  />
                </Field>

                <Field label="Whom to Meet (MARS Host)" required error={errors.hostName} hint="Full name of host employee">
                  <Input
                    placeholder="e.g. Rajesh Kumar"
                    value={f.hostName}
                    onChange={(e) => set('hostName', e.target.value)}
                  />
                </Field>

                <Field label="Visit Category" required error={errors.purpose}>
                  <Select
                    value={f.purpose}
                    onChange={(e) => set('purpose', e.target.value)}
                    options={[
                      { value: 'General Visit', label: 'Office / General Visit' },
                      { value: 'Factory Visit', label: 'Factory / Plant Floor Visit' },
                    ]}
                  />
                </Field>

                <Field label="Specific Agenda / Notes" hint="Optional details">
                  <Input
                    placeholder={f.purpose === 'Factory Visit' ? 'e.g. Line 2 Maintenance, Inspection' : 'e.g. Client Discussion, Interview'}
                    value={f.customPurpose}
                    onChange={(e) => set('customPurpose', e.target.value)}
                  />
                </Field>
              </div>

              <Field label="Laptop / Equipment Carrying" hint="Provide make, model or serial number if bringing hardware onto campus">
                <Input
                  placeholder="e.g. Dell Latitude SN: 9812903 (or leave blank if none)"
                  value={f.laptopDetails}
                  onChange={(e) => set('laptopDetails', e.target.value)}
                />
              </Field>

              {/* Photo Capture Section */}
              <div className="pt-2">
                <CameraCapture
                  label={returningVisitor ? 'Visitor Photo (Verified on File)' : 'Visitor Photo Capture'}
                  required
                  value={f.photo}
                  onChange={(val) => set('photo', val)}
                />
                {errors.photo && <p className="mt-1.5 text-xs font-semibold text-rose-600">{errors.photo}</p>}
              </div>
            </div>

            {/* Conditional Factory Visit Requirements Section */}
            {f.purpose === 'Factory Visit' && (
              <div className="rounded-2xl border-2 border-indigo-200 bg-linear-to-b from-indigo-50/40 via-white to-white p-5 sm:p-7 shadow-2xs space-y-5">
                <div className="border-b border-indigo-100 pb-3 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                    <HardHat className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Factory Safety & PPE Gear Provisions</h3>
                    <p className="text-xs text-slate-500">
                      Standard PPE is required inside manufacturing and packaging halls. Footwear size is needed for gate issuance.
                    </p>
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {/* Left: Shoe Size & PPE */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1">
                        Safety Shoe Size <span className="text-rose-500">*</span>
                      </label>
                      <p className="text-xs text-slate-500 mb-2.5">Select your standard UK/India shoe size:</p>
                      <div className="grid grid-cols-4 gap-2">
                        {SHOE_SIZES.map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => set('shoeSize', size)}
                            className={`rounded-lg py-2 text-center text-xs font-bold transition ${
                              f.shoeSize === size
                                ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-500'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Size {size}
                          </button>
                        ))}
                      </div>
                      {errors.shoeSize && <p className="mt-1.5 text-xs text-rose-600 font-semibold">{errors.shoeSize}</p>}
                    </div>

                    <div className="border-t border-slate-200 pt-3">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1">
                        Required PPE Gear
                      </label>
                      <p className="text-xs text-slate-500 mb-2.5">Items to be issued at security gate:</p>
                      <div className="space-y-2">
                        {PPE_ITEMS.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50 transition"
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
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right: Factory Safety Checklist */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <CheckSquare className="h-4 w-4 text-indigo-600" />
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Factory Safety Checklist <span className="text-rose-500">*</span>
                        </label>
                      </div>
                      <p className="text-xs text-slate-500 mb-2.5">Acknowledge all required plant rules:</p>
                      <div className="space-y-2">
                        {FACTORY_CHECKLIST.map((item) => (
                          <label
                            key={item.key}
                            className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                              f.checklist[item.key]
                                ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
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
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="leading-snug">{item.label}</span>
                          </label>
                        ))}
                      </div>
                      {errors.checklist && (
                        <div className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-semibold text-rose-700 border border-rose-200">
                          {errors.checklist}
                        </div>
                      )}
                    </div>
                    <div className="mt-3 rounded-lg bg-indigo-50/70 p-2 text-[11px] text-indigo-900 border border-indigo-100 flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span>Safety gear will be issued at the gate turnstile prior to plant entry.</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Health Declaration FORM-1839 Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">2. Health Declaration (FORM-1839)</h2>
                  <p className="text-xs text-slate-500">Mandatory food hygiene questionnaire for site clearance</p>
                </div>
                <ShieldCheck className="h-5 w-5 text-slate-400" />
              </div>

              <div className="space-y-3">
                {QUESTIONS.map(([k, text], i) => (
                  <div
                    key={k}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/40 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="text-xs sm:text-sm text-slate-800 leading-snug">
                      <span className="font-semibold text-slate-500 mr-1.5">Q{i + 1}.</span>
                      {text}
                      {errors[`health.${k}`] && (
                        <span className="block mt-0.5 text-xs font-medium text-rose-600">{errors[`health.${k}`]}</span>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {[
                        ['No', false],
                        ['Yes', true],
                      ].map(([label, val]) => (
                        <button
                          type="button"
                          key={label}
                          onClick={() => setF((s) => ({ ...s, health: { ...s.health, [k]: val } }))}
                          className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                            f.health[k] === val
                              ? val
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'bg-emerald-600 text-white shadow-xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {anyYes && (
                  <Field label="Medical Condition Details" required error={errors['health.details']}>
                    <Textarea
                      placeholder="Briefly state your symptoms or relevant medical condition..."
                      value={f.details}
                      onChange={(e) => set('details', e.target.value)}
                    />
                  </Field>
                )}
              </div>
            </div>

            {/* Step 1 Submit Button */}
            <div className="pt-2">
              <Button type="submit" className="w-full py-3.5 text-sm font-semibold flex items-center justify-center gap-2 shadow-xs">
                <span>Continue to Safety Induction & Signature</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        ) : (
          /* STEP 2: Safety Video Induction & Final Sign-off */
          <form onSubmit={submit} className="space-y-6" noValidate>
            {/* Safety Induction Video Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Safety & GMP Induction Briefing</h2>
                <p className="text-xs text-slate-500">
                  You must watch the safety induction video in its entirety. Skipping and fast-forwarding are disabled.
                </p>
              </div>

              {/* Video Player */}
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-black aspect-video flex items-center justify-center shadow-xs">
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

              {/* Video Progress Tracker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between text-xs text-slate-700 mb-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    {videoWatched ? (
                      <span className="text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 size={16} /> Induction Video Completed
                      </span>
                    ) : (
                      <span className="text-amber-700 flex items-center gap-1">
                        <Clock size={16} /> Watch video to unlock electronic signature
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {fmtSec(currentTime)} / {duration ? fmtSec(duration) : '--:--'} ({videoProgress}%)
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${videoWatched ? 'bg-emerald-500' : 'bg-brand-600'}`}
                    style={{ width: `${videoProgress}%` }}
                  />
                </div>

                {!videoWatched && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Mandatory induction rule: Forward skipping is restricted. Video must finish before your gate pass can be submitted.
                  </p>
                )}
              </div>
              {errors.video && <p className="text-xs font-semibold text-rose-600">{errors.video}</p>}
            </div>

            {/* Declaration & Signature Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Compliance Declaration & Digital Signature</h2>
                <p className="text-xs text-slate-500">
                  {!videoWatched
                    ? 'Watch the safety briefing video above to enable sign-off.'
                    : 'Review the declaration and sign with your registered full name.'}
                </p>
              </div>

              <fieldset disabled={!videoWatched} className={!videoWatched ? 'opacity-40 cursor-not-allowed select-none' : ''}>
                <label className="flex items-start gap-3 text-xs sm:text-sm text-slate-800 leading-snug cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    checked={f.gmpAcknowledged}
                    onChange={(e) => set('gmpAcknowledged', e.target.checked)}
                    disabled={!videoWatched}
                  />
                  <span>
                    I solemnly declare that all information furnished is accurate and true. I agree to abide by MARS Good Manufacturing Practice (GMP), factory safety guidelines, and security regulations during my visit.
                  </span>
                </label>
                {errors.gmpAcknowledged && <p className="mt-1.5 text-xs text-rose-600 font-semibold">{errors.gmpAcknowledged}</p>}

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500 uppercase tracking-wider">Registered Full Name</span>
                    <span className="font-bold text-slate-900 bg-white border border-slate-200 px-2.5 py-1 rounded">
                      {f.name || '—'}
                    </span>
                  </div>

                  <Field
                    label="Visitor Digital Signature (Type Full Name)"
                    required
                    error={errors.signatureName}
                    hint={`Signature must match your registered name: "${f.name || ''}"`}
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
            </div>

            {errors._ && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">{errors._}</div>}

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <Button
                type="button"
                tone="secondary"
                icon={ArrowLeft}
                onClick={() => {
                  setStep(1)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                Back to Details & Health
              </Button>
              <Button
                type="submit"
                className="flex-1 py-3 text-sm font-semibold"
                disabled={busy || !videoWatched}
              >
                {busy ? 'Submitting…' : !videoWatched ? 'Watch Video Induction to Unlock' : 'Submit Visitor Gate Pass Request'}
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  )
}
