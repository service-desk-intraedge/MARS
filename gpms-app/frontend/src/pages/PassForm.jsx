import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Paperclip,
  Plus,
  Trash2,
  X,
  Zap,
  Building2,
  Package,
  Truck,
  FileCheck2,
  AlertCircle,
  HelpCircle,
  Info
} from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { LOCATIONS, PASS_TYPES, UNITS } from '../constants.js'
import { Button, Card, ErrorState, Field, Input, Loading, PageHeader, Select, Textarea, inr } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'

const STEPS = [
  { title: 'Party & Purpose', sub: 'Consignor & reason' },
  { title: 'Material Particulars', sub: 'Schedule of items' },
  { title: 'Logistics & Transit', sub: 'Carrier & vehicle' },
  { title: 'Verification Attachments', sub: 'Photos & documents' },
  { title: 'Review & Submit', sub: 'Final declaration' },
]

const FIELD_STEP = {
  vendorId: 0,
  purpose: 0,
  poNumber: 0,
  expectedReturnDate: 0,
  fromLocation: 0,
  toLocation: 0,
  movementType: 0,
  freightAmount: 0,
  items: 1,
  vehicleNo: 2,
  driverName: 2,
  invoiceNo: 2,
  sealNo: 2,
  directReason: 4
}

export const VEHICLE_RE = /^[A-Z]{2}-?\d{1,2}-?[A-Z]{0,3}-?\d{1,4}$/i

export function isValidVehicleNumber(v) {
  if (!v) return false
  const clean = String(v).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.test(clean)
}

export function formatVehicleNumber(v) {
  if (!v) return v
  const clean = String(v).toUpperCase().replace(/[^A-Z0-9]/g, '')
  const m = clean.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/)
  if (!m) return String(v).trim().toUpperCase()
  const state = m[1]
  const rto = m[2].padStart(2, '0')
  const series = m[3]
  const num = m[4].padStart(4, '0')
  return series ? `${state}-${rto}-${series}-${num}` : `${state}-${rto}-${num}`
}
const MAX_MB = 5
const emptyItem = { materialId: '', description: '', uom: 'Nos', quantity: '', approxValue: '', remarks: '' }

const blankForm = (type) => ({
  type,
  vendorId: '',
  selectedGstin: '',
  purpose: '',
  despatchedThrough: '',
  lrRrNo: '',
  freightTerms: 'Paid',
  freightAmount: '',
  insurance: 'Arranged',
  insuranceDetails: '',
  noOfPackages: '',
  poNumber: '',
  inwardDate: new Date().toISOString().slice(0, 10),
  expectedReturnDate: '',
  fromLocation: '',
  toLocation: '',
  movementType: 'Issue',
  items: [{ ...emptyItem }],
  vehicleNo: '',
  driverName: '',
  invoiceNo: '',
  sealNo: '',
  photo: '',
})

export default function PassForm() {
  const { type, id } = useParams()
  const [params] = useSearchParams()
  const direct = params.get('direct') === '1'
  const { user, can, toast } = useAuth()
  const isDirect = direct || (user?.role === 'admin' && type === 'STORE')
  const navigate = useNavigate()
  const meta = PASS_TYPES[type]
  const isVendor = user.role === 'vendor'

  const vendors = useApi(isVendor || type === 'STORE' ? null : '/masters/vendors?active=true')
  const materials = useApi('/masters/materials?active=true')
  const existing = useApi(id ? `/gate-passes/${id}` : null)

  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [reason, setReason] = useState('')
  const [files, setFiles] = useState([])
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState(() => blankForm(type))

  useEffect(() => {
    const p = existing.data
    if (!p) return
    setF({
      ...blankForm(type),
      ...Object.fromEntries(Object.entries(p).filter(([k, v]) => k in blankForm(type) && v !== null)),
      vendorId: p.vendor?.id || '',
      selectedGstin: p.selectedGstin || p.vendor?.gstin || '',
      photo: p.photo || '',
      items: p.items.map((i) => ({
        materialId: i.materialId || '',
        description: i.description,
        uom: i.uom,
        quantity: i.quantity,
        approxValue: i.approxValue,
        remarks: i.remarks || ''
      })),
    })
  }, [existing.data, type])

  if (!meta) return <Card>Unknown gate pass type.</Card>
  if (user?.role !== 'admin' && (direct ? !can('direct') : !can(type))) return <Card>You do not have permission to raise this request.</Card>
  if (existing.error) return <ErrorState error={existing.error} />
  if (id && !existing.data) return <Loading />
  if (existing.data && (existing.data.requester.id !== user.id || existing.data.status !== 'Rejected'))
    return <Card>Only your own rejected requests can be amended and resubmitted.</Card>

  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const setItem = (i, patch) => setF((s) => ({ ...s, items: s.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  const total = f.items.reduce((s, i) => s + Number(i.approxValue || 0), 0)
  const materialList = materials.data?.data || []
  const vendorList = vendors.data?.data || []
  const selectedVendor = vendorList.find((v) => String(v.id) === String(f.vendorId))

  const validate = (n) => {
    const e = {}
    if (n === 0) {
      if (type === 'STORE') {
        if (!f.fromLocation) e.fromLocation = 'Origin location is required'
        if (!f.toLocation) e.toLocation = 'Destination location is required'
        if (f.fromLocation && f.fromLocation === f.toLocation) e.toLocation = 'From and To locations must differ'
      } else {
        if (!isVendor && !f.vendorId) e.vendorId = 'Party selection is required'
        if (type === 'INWARD' && !f.poNumber.trim()) e.poNumber = 'PO / Reference number is required'
        if (['NRGP', 'RGP', 'SCRAP'].includes(type) && !f.purpose.trim()) e.purpose = 'Purpose of movement is required'
        if (type === 'RGP' && !(f.expectedReturnDate > new Date().toISOString().slice(0, 10))) e.expectedReturnDate = 'Must be a future return date'
        if (f.freightAmount && isNaN(Number(f.freightAmount))) e.freightAmount = 'Freight must be numeric'
      }
    }
    if (n === 1)
      f.items.forEach((it, i) => {
        if (!it.description.trim()) e[`items.${i}.description`] = 'Description required'
        if (!(Number(it.quantity) > 0)) e[`items.${i}.quantity`] = 'Quantity must be > 0'
        if (it.approxValue === '' || isNaN(Number(it.approxValue)) || Number(it.approxValue) < 0) e[`items.${i}.approxValue`] = 'Approx value required'
      })
    if (n === 2 && type !== 'STORE') {
      if (!f.vehicleNo.trim()) e.vehicleNo = 'Vehicle number is required'
      else if (!isValidVehicleNumber(f.vehicleNo.trim())) e.vehicleNo = 'Invalid vehicle format. Please enter a valid registration number (e.g. TS-12-AB-3345)'
    }
    if (n === 4 && direct && !reason.trim()) e.directReason = 'A mandatory explanation is required for direct entry audit logs'
    setErrors(e)
    return !Object.keys(e).length
  }

  const payload = () => ({
    ...f,
    vendorId: f.vendorId ? Number(f.vendorId) : null,
    freightAmount: f.freightAmount === '' ? null : Number(f.freightAmount),
    noOfPackages: f.noOfPackages === '' ? null : Number(f.noOfPackages),
    expectedReturnDate: type === 'RGP' ? f.expectedReturnDate : null,
    inwardDate: type === 'INWARD' ? f.inwardDate : null,
    items: f.items.map((it) => ({
      ...it,
      materialId: it.materialId ? Number(it.materialId) : null,
      quantity: Number(it.quantity),
      approxValue: Number(it.approxValue)
    })),
    directReason: direct ? reason : (isDirect ? (reason || 'Direct Store Movement by Super Admin') : null),
  })

  const submit = async () => {
    for (let i = 0; i < 5; i++) if (!validate(i)) return setStep(i)
    setBusy(true)
    try {
      const saved = existing.data ? await api.put(`/gate-passes/${id}`, payload()) : await api.post('/gate-passes', payload())
      if (files.length) {
        const fd = new FormData()
        files.forEach((file) => fd.append('files', file))
        await api.upload(`/gate-passes/${saved.id}/attachments`, fd).catch((err) => toast(`Saved, but attachments failed: ${err.message}`, 'error'))
      }
      toast(
        existing.data
          ? `${saved.passNo} resubmitted for approval`
          : isDirect
          ? `${saved.passNo} created (direct entry, approved)`
          : type === 'INWARD'
          ? `${saved.passNo} created — routed to Security`
          : `${saved.passNo} submitted — awaiting approval`,
      )
      navigate(`/pass/${saved.id}`)
    } catch (err) {
      setErrors(err.fields)
      const firstStep = Math.min(...Object.keys(err.fields).map((k) => FIELD_STEP[k.split('.')[0]] ?? 4), 4)
      if (Object.keys(err.fields).length) setStep(firstStep)
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const addFiles = (list) => {
    const ok = Array.from(list).filter((file) => {
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return toast(`${file.name}: only PDF, JPG or PNG`, 'error'), false
      if (file.size > MAX_MB * 1024 * 1024) return toast(`${file.name}: larger than ${MAX_MB} MB`, 'error'), false
      return true
    })
    setFiles((cur) => [...cur, ...ok].slice(0, 10))
  }

  const handleVendorChange = (vendorId) => {
    const v = vendorList.find((x) => String(x.id) === String(vendorId))
    const defaultGst = v?.gstin || (v?.gstinList?.[0]?.gstin) || ''
    setF((s) => ({
      ...s,
      vendorId,
      selectedGstin: defaultGst,
    }))
  }

  const party = (
    <Field label={type === 'INWARD' ? 'Vendor / Consignor' : 'M/S. (Party / Contractor)'} required error={errors.vendorId}>
      {isVendor ? (
        <Input readOnly value={`${user.name} (your company)`} />
      ) : (
        <Select
          placeholder={vendors.loading ? 'Loading vendor master…' : 'Select party from Vendor Master'}
          value={f.vendorId}
          onChange={(e) => handleVendorChange(e.target.value)}
          options={vendorList.map((v) => ({ value: v.id, label: `${v.name} (${v.code})` }))}
        />
      )}
    </Field>
  )

  const availableGstins = selectedVendor
    ? [
        ...(selectedVendor.gstin ? [{ gstin: selectedVendor.gstin, state: 'Primary / Head Office', address: selectedVendor.address, contactPerson: selectedVendor.contactPerson, phone: selectedVendor.phone }] : []),
        ...(selectedVendor.gstinList || []).filter((g) => g.gstin && g.gstin !== selectedVendor.gstin),
      ]
    : []

  const activeGstObj = availableGstins.find((g) => g.gstin === (f.selectedGstin || selectedVendor?.gstin)) || availableGstins[0]

  const gstin = !isVendor && (
    <div className="space-y-1">
      {availableGstins.length > 1 ? (
        <Field label="Party's GSTIN No." hint="Select applicable State / Branch GSTIN" required>
          <Select
            value={f.selectedGstin || activeGstObj?.gstin || ''}
            onChange={(e) => set('selectedGstin', e.target.value)}
            options={availableGstins.map((g) => ({
              value: g.gstin,
              label: `${g.gstin} — ${g.state || 'Branch'}${g.address ? ` (${g.address})` : ''}`,
            }))}
          />
        </Field>
      ) : (
        <Field label="Party's GSTIN No." hint="Auto-filled from Vendor Master">
          <Input readOnly value={f.selectedGstin || selectedVendor?.gstin || ''} />
        </Field>
      )}
      {activeGstObj && (activeGstObj.address || activeGstObj.contactPerson) && (
        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-1.5 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-0.5">
          {activeGstObj.state && <span><strong>Branch:</strong> {activeGstObj.state}</span>}
          {activeGstObj.address && <span className="truncate max-w-xs"><strong>Address:</strong> {activeGstObj.address}</span>}
          {activeGstObj.contactPerson && <span><strong>Contact:</strong> {activeGstObj.contactPerson}</span>}
          {activeGstObj.phone && <span><strong>Ph:</strong> {activeGstObj.phone}</span>}
        </div>
      )}
    </div>
  )

  return (
    <div className="w-full max-w-full overflow-hidden space-y-6">
      <PageHeader
        crumbs={[meta.short, existing.data ? 'Amend' : 'Create']}
        title={`${existing.data ? `Amend ${existing.data.passNo}` : `${isDirect ? 'Direct Entry:' : 'New'} ${meta.label}`}`}
        subtitle={
          isDirect
            ? 'Elevated authorization — pass is approved upon submission and flagged in audit reports.'
            : existing.data
            ? `Previously rejected: “${existing.data.decisionRemarks}”. Please correct the highlighted entries and resubmit.`
            : 'Fill in the schedule to generate an official MARS plant gate pass.'
        }
        actions={
          <Button tone="secondary" icon={X} onClick={() => navigate(-1)}>
            Cancel
          </Button>
        }
      />

      {/* Step Wizard Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-5 gap-1 sm:gap-2">
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              type="button"
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              className={`flex flex-col items-center text-center transition-opacity ${
                i > step ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              <div className="flex w-full items-center">
                <div className={`h-0.5 flex-1 ${i === 0 ? 'invisible' : i <= step ? 'bg-brand-500' : 'bg-slate-200'}`} />
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition ${
                    i < step
                      ? 'bg-emerald-600 text-white'
                      : i === step
                      ? 'bg-brand-600 text-white ring-4 ring-brand-100 shadow-xs'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {i < step ? <Check size={14} /> : i + 1}
                </div>
                <div className={`h-0.5 flex-1 ${i === STEPS.length - 1 ? 'invisible' : i < step ? 'bg-brand-500' : 'bg-slate-200'}`} />
              </div>
              <div className="mt-2 text-xs font-bold text-slate-800 hidden sm:block truncate w-full">
                {s.title}
              </div>
              <div className="text-[10px] text-slate-400 hidden md:block truncate w-full">
                {s.sub}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Form Step Body */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-2xs space-y-6">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Step {step + 1}: {STEPS[step].title}
            </h2>
            <p className="text-xs text-slate-500">{STEPS[step].sub}</p>
          </div>
          <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-mono font-medium text-slate-600">
            {step + 1} of 5
          </span>
        </div>

        {/* STEP 0: Party & Basic Movement */}
        {step === 0 && type === 'STORE' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="From (Origin Location)" required error={errors.fromLocation}>
              <Select placeholder="Select origin ward / warehouse" value={f.fromLocation} onChange={(e) => set('fromLocation', e.target.value)} options={LOCATIONS} />
            </Field>
            <Field label="To (Destination Location)" required error={errors.toLocation}>
              <Select placeholder="Select destination ward / warehouse" value={f.toLocation} onChange={(e) => set('toLocation', e.target.value)} options={LOCATIONS} />
            </Field>
            <Field label="Movement Category" required error={errors.movementType}>
              <Select value={f.movementType} onChange={(e) => set('movementType', e.target.value)} options={['Issue', 'Transfer', 'Return to Store']} />
            </Field>
            <Field label="Purpose / Transfer Reason">
              <Input placeholder="e.g. Line 2 Emergency replacement" value={f.purpose} onChange={(e) => set('purpose', e.target.value)} />
            </Field>
          </div>
        )}

        {step === 0 && type === 'INWARD' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {party}
            {gstin}
            <Field label="PO / Reference Number" required error={errors.poNumber}>
              <Input placeholder="e.g. PO-2026-90412" value={f.poNumber} onChange={(e) => set('poNumber', e.target.value)} />
            </Field>
            <Field label="Inward Date" required>
              <Input type="date" value={f.inwardDate} onChange={(e) => set('inwardDate', e.target.value)} />
            </Field>
            <Field label="Movement Remarks / Consignment Notes" className="sm:col-span-2">
              <Input placeholder="Optional notes for security & receiving store..." value={f.purpose} onChange={(e) => set('purpose', e.target.value)} />
            </Field>
          </div>
        )}

        {step === 0 && ['NRGP', 'RGP', 'SCRAP'].includes(type) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {party}
            {gstin}
            <Field label="Purpose of being sent out" required error={errors.purpose} className="sm:col-span-2">
              <Input placeholder="e.g. Motor servicing / Scrap recycling disposal / Customer sample" value={f.purpose} onChange={(e) => set('purpose', e.target.value)} />
            </Field>
            {type === 'RGP' && (
              <>
                <Field label="Expected Return Date" required error={errors.expectedReturnDate} hint="Items must return by this date">
                  <Input type="date" min={new Date().toISOString().slice(0, 10)} value={f.expectedReturnDate} onChange={(e) => set('expectedReturnDate', e.target.value)} />
                </Field>
                <Field label="Gate Pass Serial No." hint="Assigned upon submit">
                  <Input readOnly value={existing.data?.passNo || 'Auto-generated on submission'} className="font-mono bg-slate-50" />
                </Field>
              </>
            )}
            <Field label="Despatched Through (Carrier)">
              <Input placeholder="e.g. VRL Logistics, Self Driver" value={f.despatchedThrough} onChange={(e) => set('despatchedThrough', e.target.value)} />
            </Field>
            <Field label="LR / RR / Docket No.">
              <Input placeholder="e.g. LR-981248" value={f.lrRrNo} onChange={(e) => set('lrRrNo', e.target.value)} />
            </Field>
            <Field label="Freight Terms & Value" error={errors.freightAmount}>
              <div className="flex gap-2">
                <div className="w-36 shrink-0">
                  <Select
                    value={f.freightTerms}
                    onChange={(e) => {
                      const val = e.target.value
                      set('freightTerms', val)
                      if (val === 'Not Applicable') set('freightAmount', '')
                    }}
                    options={['Paid', 'To Pay', 'Not Applicable']}
                  />
                </div>
                <Input
                  placeholder={f.freightTerms === 'Not Applicable' ? 'Not Applicable' : 'Amount ₹'}
                  inputMode="decimal"
                  disabled={f.freightTerms === 'Not Applicable'}
                  value={f.freightTerms === 'Not Applicable' ? '' : f.freightAmount}
                  onChange={(e) => set('freightAmount', e.target.value)}
                />
              </div>
            </Field>
            <Field label="Transit Insurance">
              <div className="flex gap-2">
                <div className="w-40 shrink-0">
                  <Select
                    value={f.insurance}
                    onChange={(e) => {
                      const val = e.target.value
                      set('insurance', val)
                      if (val === 'Not Applicable') set('insuranceDetails', '')
                    }}
                    options={['Arranged', 'To be arranged', 'Not Applicable']}
                  />
                </div>
                <Input
                  placeholder={f.insurance === 'Not Applicable' ? 'Not Applicable' : 'Policy / Insurance details'}
                  disabled={f.insurance === 'Not Applicable'}
                  value={f.insurance === 'Not Applicable' ? '' : (f.insuranceDetails || '')}
                  onChange={(e) => set('insuranceDetails', e.target.value)}
                />
              </div>
            </Field>
            <Field label="Number of Packages / Cartons">
              <Input type="number" min="0" placeholder="e.g. 5" value={f.noOfPackages} onChange={(e) => set('noOfPackages', e.target.value)} />
            </Field>
          </div>
        )}

        {/* STEP 1: Material Schedule */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Item Line Schedule ({f.items.length})
              </span>
              <Button
                tone="secondary"
                size="sm"
                icon={Plus}
                disabled={f.items.length >= 50}
                onClick={() => set('items', [...f.items, { ...emptyItem }])}
              >
                Add Another Item
              </Button>
            </div>

            <div className="space-y-4">
              {f.items.map((it, i) => (
                <div key={i} className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 relative space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-700 text-[10px]">
                        {i + 1}
                      </span>
                      Item Entry #{i + 1}
                    </span>
                    {f.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => set('items', f.items.filter((_, j) => j !== i))}
                        className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1"
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Material Code (From Master)">
                      <Select
                        placeholder="— Select master code —"
                        value={it.materialId}
                        onChange={(e) => {
                          const m = materialList.find((x) => String(x.id) === e.target.value)
                          setItem(i, m ? { materialId: m.id, description: it.description || m.code, uom: m.uom || it.uom, approxValue: m.defaultRate && it.quantity ? m.defaultRate * Number(it.quantity) : it.approxValue } : { materialId: '' })
                        }}
                        options={materialList.map((m) => ({ value: m.id, label: m.category ? `${m.code} (${m.category})` : m.code }))}
                      />
                    </Field>

                    <Field label="Item Description" required error={errors[`items.${i}.description`]} className="lg:col-span-2">
                      <Input placeholder="Full item description..." value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
                    </Field>

                    <Field label="Unit of Measure" required>
                      <Select value={it.uom} onChange={(e) => setItem(i, { uom: e.target.value })} options={UNITS} />
                    </Field>

                    <Field label="Quantity" required error={errors[`items.${i}.quantity`]}>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={it.quantity}
                        onChange={(e) => {
                          const m = materialList.find((x) => x.id === Number(it.materialId))
                          setItem(i, { quantity: e.target.value, ...(m?.defaultRate ? { approxValue: m.defaultRate * Number(e.target.value || 0) } : {}) })
                        }}
                      />
                    </Field>

                    <Field label="Rate (₹)">
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0.00"
                        value={it.quantity && it.approxValue ? Number((it.approxValue / it.quantity).toFixed(2)) : ''}
                        onChange={(e) => setItem(i, { approxValue: Number(e.target.value) * Number(it.quantity || 0) })}
                      />
                    </Field>

                    <Field label="Total Approx Value (₹)" required error={errors[`items.${i}.approxValue`]}>
                      <Input type="number" min="0" step="any" placeholder="0.00" value={it.approxValue} onChange={(e) => setItem(i, { approxValue: e.target.value })} />
                    </Field>

                    <Field label="Remarks / Serial No." className="sm:col-span-2 lg:col-span-4">
                      <Input placeholder="Serial numbers, specifications, or conditions..." value={it.remarks} onChange={(e) => setItem(i, { remarks: e.target.value })} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between">
              <span className="text-xs uppercase font-bold tracking-wider text-slate-600">Total Declared Value</span>
              <span className="text-xl font-bold text-brand-700">{inr(total)}</span>
            </div>
          </div>
        )}

        {/* STEP 2: Logistics & Dispatch */}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vehicle Registration No." required={type !== 'STORE'} error={errors.vehicleNo} hint="Format: TS-12-AB-3345">
              <Input
                placeholder="e.g. TS-12-AB-3345"
                value={f.vehicleNo}
                onChange={(e) => set('vehicleNo', e.target.value.toUpperCase())}
                onBlur={(e) => set('vehicleNo', formatVehicleNumber(e.target.value))}
              />
            </Field>
            <Field label="Driver / Carrier Name">
              <Input placeholder="Driver full name..." value={f.driverName} onChange={(e) => set('driverName', e.target.value)} />
            </Field>
            <Field label={type === 'SCRAP' ? 'DC / Tax Invoice No.' : 'Commercial Invoice No.'}>
              <Input placeholder="e.g. INV-98123" value={f.invoiceNo} onChange={(e) => set('invoiceNo', e.target.value)} />
            </Field>
            {['NRGP', 'SCRAP'].includes(type) && (
              <Field label="Container / Truck Seal No." hint="Security will physically verify and record at gate exit">
                <Input placeholder="e.g. SL-981240" value={f.sealNo} onChange={(e) => set('sealNo', e.target.value)} />
              </Field>
            )}
          </div>
        )}

        {/* STEP 3: Attachments & Photo */}
        {step === 3 && (
          <div className="space-y-6">
            <CameraCapture
              label="Gate Pass / Material Photo Snapshot"
              value={f.photo}
              onChange={(val) => set('photo', val)}
            />

            <div>
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-brand-500 hover:bg-brand-50/20 transition">
                <Paperclip className="h-6 w-6 text-slate-400" />
                <span className="text-sm font-semibold text-slate-800">
                  Click or drag to attach Invoices, DC, PO or Challan
                </span>
                <span className="text-xs text-slate-400">PDF, JPG or PNG · up to {MAX_MB} MB each · max 10 files</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(e) => {
                    addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>

              {existing.data?.attachments.length > 0 && (
                <p className="mt-3 text-xs text-slate-500">
                  Already attached: {existing.data.attachments.map((a) => a.name).join(', ')}
                </p>
              )}

              {files.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {files.map((file, i) => (
                    <li key={i} className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs">
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <Paperclip size={14} className="text-slate-400" />
                        {file.name}
                        <span className="text-[10px] text-slate-400">({Math.ceil(file.size / 1024)} KB)</span>
                      </span>
                      <button
                        type="button"
                        className="text-rose-500 hover:text-rose-700"
                        onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      >
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: Review & Submit */}
        {step === 4 && (
          <div className="space-y-6 text-sm">
            {f.photo && (
              <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                <button
                  type="button"
                  onClick={() => setPreviewPhoto({ src: f.photo, title: 'Material Snapshot Preview' })}
                  className="group relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 shadow-xs hover:ring-2 hover:ring-brand-500 transition"
                >
                  <img src={f.photo} alt="Request Preview" className="h-full w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 py-0.5 text-[9px] text-center font-medium text-white">
                    Click to view
                  </span>
                </button>
                <div>
                  <div className="text-xs font-bold text-slate-900">Material Snapshot Captured</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Gate security and authorizing approvers will inspect this image against the physical carrier.
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3 text-xs">
                {[
                  ['Pass Category', meta.label],
                  type === 'STORE'
                    ? ['Movement Transfer', `${f.fromLocation} → ${f.toLocation} (${f.movementType})`]
                    : ['Party / Contractor', isVendor ? user.name : selectedVendor?.name],
                  type !== 'STORE' && !isVendor && ['Party GSTIN', f.selectedGstin || selectedVendor?.gstin],
                  ['Purpose of Movement', f.purpose],
                  type === 'RGP' && ['Expected Return Date', f.expectedReturnDate],
                  type === 'INWARD' && ['PO / Reference No.', f.poNumber],
                  type !== 'STORE' && ['Vehicle No.', f.vehicleNo],
                  ['Driver / Carrier', f.driverName],
                  ['Invoice / DC No.', f.invoiceNo],
                  f.sealNo && ['Container Seal No.', f.sealNo],
                  ['Attached Documents', files.length ? files.map((x) => x.name).join(', ') : 'None'],
                  ['Approval Workflow', isDirect ? `${user.name} (Direct Entry — Auto Authorized)` : 'Assigned to Plant Approver'],
                ]
                  .filter(Boolean)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-slate-400 font-semibold uppercase text-[10px]">{k}</dt>
                      <dd className="font-semibold text-slate-900 text-xs mt-0.5 truncate">{v || '—'}</dd>
                    </div>
                  ))}
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-700">
                Item Line Schedule ({f.items.length})
              </div>
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left text-xs whitespace-nowrap min-w-max">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="px-4 py-2">#</th>
                      <th className="px-4 py-2">Description</th>
                      <th className="px-4 py-2">UoM</th>
                      <th className="px-4 py-2 text-right">Qty</th>
                      <th className="px-4 py-2 text-right">Rate</th>
                      <th className="px-4 py-2 text-right">Total Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {f.items.map((it, i) => (
                      <tr key={i}>
                        <td className="px-4 py-2.5 font-mono text-slate-400">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{it.description}</td>
                        <td className="px-4 py-2.5 text-slate-500">{it.uom}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900">{it.quantity}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                          {it.quantity && it.approxValue ? inr(it.approxValue / it.quantity) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900">{inr(it.approxValue)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/80 font-bold border-t border-slate-200">
                      <td colSpan={5} className="px-4 py-2.5 text-right uppercase text-[11px] text-slate-600">
                        Total Declared Amount
                      </td>
                      <td className="px-4 py-2.5 text-right text-sm text-brand-700">{inr(total)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {direct && (
              <Field
                label="Reason for Direct Entry"
                required
                error={errors.directReason}
                hint="Mandatory justification recorded in the compliance audit trail"
              >
                <Textarea
                  placeholder="Explain why this entry bypassed normal departmental approval..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <Button
            tone="secondary"
            icon={ArrowLeft}
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            Previous
          </Button>

          {step < 4 ? (
            <Button onClick={() => validate(step) && setStep(step + 1)}>
              Continue to Step {step + 2} <ArrowRight size={16} />
            </Button>
          ) : (
            <Button onClick={submit} disabled={busy}>
              {busy
                ? 'Submitting Gate Pass…'
                : isDirect
                ? 'Generate Direct Gate Pass'
                : type === 'INWARD'
                ? 'Create'
                : 'Submit Gate Pass for Approval'}
            </Button>
          )}
        </div>
      </div>

      {/* Image Preview Modal */}
      {previewPhoto && (
        <ImagePreviewModal
          src={previewPhoto.src}
          title={previewPhoto.title}
          onClose={() => setPreviewPhoto(null)}
        />
      )}
    </div>
  )
}
