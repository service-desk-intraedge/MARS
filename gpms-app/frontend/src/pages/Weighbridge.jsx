import { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { 
  Scale, Camera, Plus, Search, X, CheckCircle2, Clock, 
  AlertTriangle, ArrowUpRight, Calculator, Truck, FileText
} from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Select, Table, fmtDateTime } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'

import { formatVehicleNumber, isValidVehicleNumber } from './PassForm.jsx'

const blank = { gatePassId: '', partyName: '', material: '', vehicleNo: '', slipNo: '', invoiceNo: '', inTime: '', outTime: '', grossWeight: '', tareWeight: '', photo: '' }
const toIso = (local) => (local ? new Date(local).toISOString() : null)

export default function Weighbridge() {
  const { user, toast, searchQuery } = useAuth()
  const [searchParams] = useSearchParams()
  const q = searchQuery || searchParams.get('q') || ''
  const [f, setF] = useState(blank)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const [statusFilter, setStatusFilter] = useState('All')
  const [localSearch, setLocalSearch] = useState('')

  const passes = useApi('/gate-passes?status=Approved&limit=200')
  const entries = useApi(`/weighbridge${qs({ q: q.trim() || undefined })}`)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const allEntries = entries.data?.data || []
  const weighed = new Set(allEntries.filter((w) => w.status !== 'Rejected').map((w) => w.gatePassId))
  const linkable = (passes.data?.data || []).filter((p) => p.type !== 'STORE' && !weighed.has(p.id))
  const linked = linkable.find((p) => String(p.id) === String(f.gatePassId))
  
  const grossNum = Number(f.grossWeight) || 0
  const tareNum = Number(f.tareWeight) || 0
  const net = f.grossWeight !== '' && f.tareWeight !== '' ? grossNum - tareNum : ''

  // Metric stats
  const totalWeighed = allEntries.length
  const pendingApprovals = allEntries.filter((w) => w.status === 'Pending').length
  const approvedWeighments = allEntries.filter((w) => w.status === 'Approved').length
  const totalNetWeightKg = allEntries.reduce((sum, w) => sum + (Number(w.net) || 0), 0)

  // Filtered rows for the register table
  const filteredEntries = useMemo(() => {
    return allEntries.filter((w) => {
      if (statusFilter !== 'All' && w.status !== statusFilter) return false
      if (localSearch.trim()) {
        const query = localSearch.toLowerCase().trim()
        const matches =
          (w.slipNo && String(w.slipNo).toLowerCase().includes(query)) ||
          (w.vehicleNo && w.vehicleNo.toLowerCase().includes(query)) ||
          (w.partyName && w.partyName.toLowerCase().includes(query)) ||
          (w.gatePassNo && w.gatePassNo.toLowerCase().includes(query)) ||
          (w.material && w.material.toLowerCase().includes(query))
        if (!matches) return false
      }
      return true
    })
  }, [allEntries, statusFilter, localSearch])

  const onGatePassChange = (gpId) => {
    if (!gpId) {
      setF((s) => ({ ...s, gatePassId: '' }))
      return
    }
    const gp = linkable.find((p) => String(p.id) === String(gpId))
    setF((s) => ({
      ...s,
      gatePassId: gpId,
      partyName: gp?.partyName || s.partyName,
      material: gp?.firstItem || s.material,
      vehicleNo: gp?.vehicleNo || s.vehicleNo,
      invoiceNo: gp?.invoiceNo || s.invoiceNo,
    }))
  }

  const submit = async () => {
    const e = {}
    const veh = (f.vehicleNo.trim() || linked?.vehicleNo || '').trim()
    if (!veh) e.vehicleNo = 'Vehicle number is required'
    else if (!isValidVehicleNumber(veh)) e.vehicleNo = 'Invalid vehicle format. Please enter a valid registration number (e.g. TS-12-AB-3345)'
    if (!f.slipNo.trim()) e.slipNo = 'Slip number is required'
    if (!f.inTime) e.inTime = 'In-time is required'
    if (!(Number(f.grossWeight) > 0)) e.grossWeight = 'Enter gross weight'
    if (!(Number(f.tareWeight) > 0)) e.tareWeight = 'Enter tare weight'
    else if (net !== '' && net <= 0) e.tareWeight = 'Tare must be strictly less than gross'
    if (f.outTime && f.inTime && f.outTime < f.inTime) e.outTime = 'Out-time must be after in-time'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const w = await api.post('/weighbridge', {
        gatePassId: f.gatePassId ? Number(f.gatePassId) : null,
        partyName: f.partyName.trim() || linked?.partyName || null,
        material: f.material.trim() || linked?.firstItem || null,
        vehicleNo: formatVehicleNumber(f.vehicleNo.trim() || linked?.vehicleNo || ''),
        slipNo: f.slipNo.trim(),
        invoiceNo: f.invoiceNo || null,
        inTime: toIso(f.inTime),
        outTime: toIso(f.outTime),
        grossWeight: Number(f.grossWeight),
        tareWeight: Number(f.tareWeight),
        photo: f.photo || null,
      })
      toast(w.status === 'Approved' ? `Weighment ${w.slipNo} recorded (net ${w.net} kg) — Approved` : `Weighment ${w.slipNo} submitted (net ${w.net} kg) — awaiting approval`)
      setF(blank)
      entries.reload()
    } catch (err) {
      setErrors(err.fields || {})
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader 
        crumbs={['Store', 'Weighbridge']} 
        title="Weighbridge Entry & Scale Register" 
        subtitle="Gross and tare weight logging with automated net tonnage computation." 
      />

      {/* KPI Stats Bar */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Weighments</span>
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Scale size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{totalWeighed}</div>
          <div className="mt-1 text-[11px] text-slate-400">Total slips registered</div>
        </div>

        <div 
          onClick={() => setStatusFilter('Pending')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-amber-300 hover:bg-amber-50/20 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Pending Review</span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-amber-600">{pendingApprovals}</div>
          <div className="mt-1 text-[11px] text-slate-400">Awaiting approver sign-off</div>
        </div>

        <div 
          onClick={() => setStatusFilter('Approved')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-emerald-300 hover:bg-emerald-50/20 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Approved</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600">{approvedWeighments}</div>
          <div className="mt-1 text-[11px] text-slate-400">Confirmed weight tickets</div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Net Volume (MT)</span>
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <Truck size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-indigo-700">
            {(totalNetWeightKg / 1000).toFixed(1)} MT
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{totalNetWeightKg.toLocaleString('en-IN')} kg net moved</div>
        </div>
      </div>

      {/* Entry Form Card */}
      <Card 
        title={
          <div className="flex items-center gap-2">
            <Scale size={18} className="text-brand-600" />
            <span>Record New Scale Weighment</span>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Section 1: Linked Gate Pass & General Info */}
          <div>
            <div className="mb-3 text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <FileText size={14} className="text-slate-400" />
              <span>Consignment & Slip Information</span>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Linked Gate Pass No." hint="Optional autofill from approved gate passes" error={errors.gatePassId}>
                <Select 
                  placeholder={passes.loading ? 'Loading…' : 'None / Standalone Weighment'} 
                  value={f.gatePassId} 
                  onChange={(e) => onGatePassChange(e.target.value)} 
                  options={[{ value: '', label: 'None (Standalone / Direct Weighment)' }, ...linkable.map((p) => ({ value: p.id, label: `${p.passNo} — ${p.vehicleNo || p.partyName || ''}` }))]} 
                />
              </Field>

              <Field label="Vehicle No." required error={errors.vehicleNo} hint={f.gatePassId ? 'Autofilled from linked pass' : 'e.g. MH-12-AB-1234'}>
                <Input
                  value={f.vehicleNo}
                  onChange={(e) => set('vehicleNo', e.target.value.toUpperCase())}
                  onBlur={(e) => set('vehicleNo', formatVehicleNumber(e.target.value))}
                  placeholder="Vehicle registration number"
                />
              </Field>

              <Field label="Slip No." required error={errors.slipNo} hint="Physical scale slip number">
                <Input value={f.slipNo} onChange={(e) => set('slipNo', e.target.value)} placeholder="e.g. WB-2026-0001" />
              </Field>

              <Field label="Party / Vendor Name" hint={f.gatePassId ? 'Autofilled from linked gate pass' : 'Client or vendor'}>
                <Input value={f.partyName} onChange={(e) => set('partyName', e.target.value)} placeholder="Enter party name" />
              </Field>

              <Field label="Description of Material" hint={f.gatePassId ? 'Autofilled from linked gate pass' : 'Commodity description'}>
                <Input value={f.material} onChange={(e) => set('material', e.target.value)} placeholder="e.g. Raw materials / Corrugated boxes" />
              </Field>

              <Field label="Invoice / DC No." hint="Delivery challan or invoice ref">
                <Input value={f.invoiceNo} onChange={(e) => set('invoiceNo', e.target.value)} placeholder="Invoice / DC number" />
              </Field>
            </div>
          </div>

          {/* Section 2: Weight Scale Readout with Live Net Computation */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="mb-3 text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Calculator size={14} className="text-brand-600" />
                <span>Scale Timestamp & Weight Readings</span>
              </span>
              {net !== '' && net > 0 && (
                <span className="text-xs font-semibold text-brand-700">
                  Computed Net: {Number(net).toLocaleString('en-IN')} kg ({(net / 1000).toFixed(2)} MT)
                </span>
              )}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5 items-start">
              <Field label="In-Time" required error={errors.inTime}>
                <Input type="datetime-local" value={f.inTime} onChange={(e) => set('inTime', e.target.value)} className="text-xs py-2" />
              </Field>

              <Field label="Out-Time" error={errors.outTime} hint="Optional at entry">
                <Input type="datetime-local" value={f.outTime} onChange={(e) => set('outTime', e.target.value)} className="text-xs py-2" />
              </Field>

              <Field label="Gross Wt. (Kg)" required error={errors.grossWeight} hint="Total loaded weight">
                <Input 
                  type="number" 
                  min="0" 
                  step="any" 
                  value={f.grossWeight} 
                  onChange={(e) => set('grossWeight', e.target.value)} 
                  placeholder="e.g. 24500"
                  className="font-semibold text-slate-900"
                />
              </Field>

              <Field label="Tare Wt. (Kg)" required error={errors.tareWeight} hint="Empty vehicle weight">
                <Input 
                  type="number" 
                  min="0" 
                  step="any" 
                  value={f.tareWeight} 
                  onChange={(e) => set('tareWeight', e.target.value)} 
                  placeholder="e.g. 10200"
                  className="font-semibold text-slate-900"
                />
              </Field>

              <Field label="Net Wt. (Kg)" hint="Gross minus Tare">
                <div className={`flex items-center h-10 px-3.5 rounded-xl border font-bold text-sm ${
                  net !== '' && net > 0 
                    ? 'border-brand-300 bg-white text-brand-700 shadow-2xs' 
                    : 'border-slate-200 bg-slate-100/80 text-slate-400'
                }`}>
                  {net !== '' ? `${Number(net).toLocaleString('en-IN')} kg` : 'Auto-computed'}
                </div>
              </Field>
            </div>
          </div>

          {/* Section 3: Photo Verification */}
          <div className="pt-2">
            <CameraCapture
              label="Scale Display / Physical Slip Snapshot"
              value={f.photo}
              onChange={(val) => set('photo', val)}
            />
          </div>

          {/* Form Actions Footer */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
            <div className="text-xs text-slate-400">
              {user?.role === 'admin' 
                ? 'Super Admin submission: Weighment is automatically approved and recorded to the register.'
                : 'Submissions are sent for review and status logged into the plant register.'}
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <Button 
                type="button" 
                tone="secondary" 
                onClick={() => { setF(blank); setErrors({}) }}
                disabled={busy}
                className="w-full sm:w-auto"
              >
                Reset
              </Button>
              <Button 
                icon={Scale} 
                disabled={busy} 
                onClick={submit} 
                className="w-full sm:w-auto px-6 py-2.5"
              >
                {busy ? 'Submitting…' : user?.role === 'admin' ? 'Submit Weighment (Direct)' : 'Submit Weighment'}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Scale Register Table Card */}
      <Card 
        title={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">Weighment Register</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {filteredEntries.length} entries
              </span>
            </div>
            {statusFilter !== 'All' && (
              <button 
                type="button" 
                onClick={() => setStatusFilter('All')} 
                className="text-xs text-brand-600 hover:underline flex items-center gap-1"
              >
                Show all <X size={12} />
              </button>
            )}
          </div>
        } 
        className="mt-6 min-w-0" 
        pad={false}
      >
        {/* Table Search & Status Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50/60 border-b border-slate-100">
          <div className="relative w-full sm:w-80">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search slip, vehicle, party..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-8.5 pr-8 text-xs py-1.5"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium">Status:</span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
              {['All', 'Pending', 'Approved'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    statusFilter === st 
                      ? 'bg-brand-600 text-white shadow-2xs' 
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!entries.data ? (
          <Loading />
        ) : (
          <>
            {/* Mobile Card-Based List View (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100">
              {filteredEntries.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-400">
                  No weighment tickets registered yet
                </div>
              ) : (
                filteredEntries.map((w, idx) => (
                  <div
                    key={w.id}
                    className={`p-4 active:bg-slate-100 transition flex flex-col gap-2.5 ${
                      idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    {/* Top Row: Slip No + Photo + Status Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {w.photo && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhoto({ src: w.photo, title: `Weighment Photo: Slip ${w.slipNo}` })}
                            className="group relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 shadow-2xs"
                          >
                            <img src={w.photo} alt={`Slip ${w.slipNo}`} className="h-full w-full object-cover" />
                          </button>
                        )}
                        <div>
                          <span className="font-bold text-sm text-brand-700 tracking-tight block">
                            {w.slipNo}
                          </span>
                          {w.gatePassNo ? (
                            <span className="text-[11px] font-medium text-slate-600 block">
                              Pass: {w.gatePassNo}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 block font-medium">
                              Standalone
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0">
                        <Badge tone={w.status}>{w.status}</Badge>
                      </div>
                    </div>

                    {/* Middle: Party & Vehicle */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate" title={w.partyName}>
                        {w.partyName || '—'}
                      </span>
                      <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                        {w.vehicleNo}
                      </span>
                    </div>

                    {/* Weights Metric Strip */}
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50/80 p-2 text-center border border-slate-100 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-medium block">Gross</span>
                        <span className="font-semibold text-slate-700">{Number(w.gross).toLocaleString('en-IN')} kg</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-medium block">Tare</span>
                        <span className="font-semibold text-slate-700">{Number(w.tare).toLocaleString('en-IN')} kg</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-brand-600 uppercase font-bold block">Net Wt.</span>
                        <span className="font-bold text-brand-700">{Number(w.net).toLocaleString('en-IN')} kg</span>
                      </div>
                    </div>

                    {/* Bottom: In-Time */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100/80">
                      <span>In-Time:</span>
                      <span>{fmtDateTime(w.inTime)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table View (>= sm) */}
            <div className="hidden sm:block">
              <Table
                rows={filteredEntries}
                empty="No weighment tickets registered yet"
                columns={[
                  { 
                    key: 'slipNo', 
                    label: 'Slip No.', 
                    render: (w) => <span className="font-semibold text-brand-700">{w.slipNo}</span> 
                  },
                  {
                    key: 'photo',
                    label: 'Photo',
                    render: (w) =>
                      w.photo ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: w.photo, title: `Weighment Photo: Slip ${w.slipNo}` })}
                          className="group relative h-8 w-8 overflow-hidden rounded-lg border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition"
                        >
                          <img src={w.photo} alt={`Slip ${w.slipNo}`} className="h-full w-full object-cover" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      ),
                  },
                  { 
                    key: 'gatePassNo', 
                    label: 'Gate Pass', 
                    render: (w) => w.gatePassNo ? (
                      <span className="font-medium text-slate-800">{w.gatePassNo}</span>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">Standalone</span>
                    )
                  },
                  { 
                    key: 'partyName', 
                    label: 'Party', 
                    render: (w) => <span className="max-w-[150px] truncate block" title={w.partyName}>{w.partyName || '—'}</span> 
                  },
                  { 
                    key: 'vehicleNo', 
                    label: 'Vehicle', 
                    render: (w) => <span className="font-semibold text-slate-900">{w.vehicleNo}</span> 
                  },
                  { 
                    key: 'inTime', 
                    label: 'In-Time', 
                    render: (w) => <span className="text-xs text-slate-600">{fmtDateTime(w.inTime)}</span> 
                  },
                  { 
                    key: 'gross', 
                    label: 'Gross (Kg)', 
                    className: 'text-right font-medium',
                    render: (w) => Number(w.gross).toLocaleString('en-IN')
                  },
                  { 
                    key: 'tare', 
                    label: 'Tare (Kg)', 
                    className: 'text-right font-medium',
                    render: (w) => Number(w.tare).toLocaleString('en-IN')
                  },
                  { 
                    key: 'net', 
                    label: 'Net Wt. (Kg)', 
                    className: 'text-right',
                    render: (w) => <span className="font-bold text-brand-700">{Number(w.net).toLocaleString('en-IN')}</span> 
                  },
                  { 
                    key: 'status', 
                    label: 'Status', 
                    render: (w) => <Badge tone={w.status}>{w.status}</Badge> 
                  },
                ]}
              />
            </div>
          </>
        )}
      </Card>

      {previewPhoto && (
        <ImagePreviewModal
          src={previewPhoto.src}
          title={previewPhoto.title}
          onClose={() => setPreviewPhoto(null)}
        />
      )}
    </>
  )
}
