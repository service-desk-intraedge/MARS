import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Scale, Camera } from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Select, Table, fmtDateTime } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'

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
  const passes = useApi('/gate-passes?status=Approved&limit=200')
  const entries = useApi(`/weighbridge${qs({ q: q.trim() || undefined })}`)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const weighed = new Set((entries.data?.data || []).filter((w) => w.status !== 'Rejected').map((w) => w.gatePassId))
  const linkable = (passes.data?.data || []).filter((p) => p.type !== 'STORE' && !weighed.has(p.id))
  const linked = linkable.find((p) => String(p.id) === String(f.gatePassId))
  const net = f.grossWeight !== '' && f.tareWeight !== '' ? Number(f.grossWeight) - Number(f.tareWeight) : ''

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
    if (!f.vehicleNo.trim() && !linked?.vehicleNo) e.vehicleNo = 'Vehicle number is required'
    if (!f.slipNo.trim()) e.slipNo = 'Required'
    if (!f.inTime) e.inTime = 'Required'
    if (!(Number(f.grossWeight) > 0)) e.grossWeight = 'Enter gross weight'
    if (!(Number(f.tareWeight) > 0)) e.tareWeight = 'Enter tare weight'
    else if (net !== '' && net <= 0) e.tareWeight = 'Tare must be less than gross'
    if (f.outTime && f.inTime && f.outTime < f.inTime) e.outTime = 'Out time must be after in time'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const w = await api.post('/weighbridge', {
        gatePassId: f.gatePassId ? Number(f.gatePassId) : null,
        partyName: f.partyName.trim() || linked?.partyName || null,
        material: f.material.trim() || linked?.firstItem || null,
        vehicleNo: (f.vehicleNo.trim() || linked?.vehicleNo || '').toUpperCase(),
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
      <PageHeader crumbs={['Store', 'Weighbridge']} title="Weighbridge Entry" subtitle="Matches the Outward Warehouse Weighment Register. Net weight is calculated automatically." />
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Linked Gate Pass No." hint="Optional — select to autofill, or leave blank for unlinked entry" error={errors.gatePassId}>
            <Select placeholder={passes.loading ? 'Loading…' : 'None / Standalone Weighment'} value={f.gatePassId} onChange={(e) => onGatePassChange(e.target.value)} options={[{ value: '', label: 'None (Standalone / Direct Weighment)' }, ...linkable.map((p) => ({ value: p.id, label: `${p.passNo} — ${p.vehicleNo || ''}` }))]} />
          </Field>
          <Field label="Party Name" hint={f.gatePassId ? 'Autofilled from linked gate pass' : 'Enter party / vendor name'}>
            <Input value={f.partyName} onChange={(e) => set('partyName', e.target.value)} placeholder="Party / Vendor name" />
          </Field>
          <Field label="Description of Material" hint={f.gatePassId ? 'Autofilled from linked gate pass' : 'Enter material description'}>
            <Input value={f.material} onChange={(e) => set('material', e.target.value)} placeholder="Material description" />
          </Field>
          <Field label="Vehicle No." required error={errors.vehicleNo} hint={f.gatePassId ? 'Autofilled from linked pass' : 'e.g. MH-12-AB-1234'}>
            <Input value={f.vehicleNo} onChange={(e) => set('vehicleNo', e.target.value.toUpperCase())} placeholder="Vehicle number" />
          </Field>
          <Field label="Invoice No."><Input value={f.invoiceNo} onChange={(e) => set('invoiceNo', e.target.value)} placeholder="Invoice / DC number" /></Field>
          <Field label="Slip No." required error={errors.slipNo}><Input value={f.slipNo} onChange={(e) => set('slipNo', e.target.value)} placeholder="Weighbridge slip no." /></Field>
        </div>
        <div className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="In Time" required error={errors.inTime}><Input type="datetime-local" value={f.inTime} onChange={(e) => set('inTime', e.target.value)} /></Field>
          <Field label="Out Time" error={errors.outTime}><Input type="datetime-local" value={f.outTime} onChange={(e) => set('outTime', e.target.value)} /></Field>
          <Field label="Gross Wt. (Kg)" required error={errors.grossWeight}><Input type="number" min="0" step="any" value={f.grossWeight} onChange={(e) => set('grossWeight', e.target.value)} /></Field>
          <Field label="Tare Wt. (Kg)" required error={errors.tareWeight}><Input type="number" min="0" step="any" value={f.tareWeight} onChange={(e) => set('tareWeight', e.target.value)} /></Field>
          <Field label="Net Wt. (Kg)" hint="Auto-calculated"><Input readOnly value={net} className="font-bold" /></Field>
        </div>

        <div className="mt-5 max-w-md">
          <CameraCapture
            label="Weighbridge Photo / Scale Display Snapshot"
            value={f.photo}
            onChange={(val) => set('photo', val)}
          />
        </div>

        <div className="mt-4 flex justify-end">
          <Button icon={Scale} disabled={busy} onClick={submit}>{busy ? 'Submitting…' : user?.role === 'admin' ? 'Submit Weighment (Direct)' : 'Submit Weighment'}</Button>
        </div>
      </Card>

      <Card title="Weighment Register" className="mt-6" pad={false}>
        {!entries.data ? (
          <Loading />
        ) : (
          <Table
            rows={entries.data.data}
            columns={[
              { key: 'slipNo', label: 'Slip No.', render: (w) => <span className="font-semibold">{w.slipNo}</span> },
              {
                key: 'photo',
                label: 'Photo',
                render: (w) =>
                  w.photo ? (
                    <button
                      type="button"
                      onClick={() => setPreviewPhoto({ src: w.photo, title: `Weighment Photo: Slip ${w.slipNo}` })}
                      className="group relative h-9 w-9 overflow-hidden rounded-lg border border-slate-200 shadow-xs hover:ring-2 hover:ring-brand-500"
                    >
                      <img src={w.photo} alt={`Slip ${w.slipNo}`} className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  ),
              },
              { key: 'gatePassNo', label: 'Gate Pass', render: (w) => w.gatePassNo || <span className="text-xs text-slate-400">Standalone</span> },
              { key: 'partyName', label: 'Party', render: (w) => w.partyName || '—' },
              { key: 'vehicleNo', label: 'Vehicle' },
              { key: 'inTime', label: 'In', render: (w) => fmtDateTime(w.inTime), className: 'whitespace-nowrap' },
              { key: 'gross', label: 'Gross', className: 'text-right' },
              { key: 'tare', label: 'Tare', className: 'text-right' },
              { key: 'net', label: 'Net (Kg)', render: (w) => <b>{w.net}</b>, className: 'text-right' },
              { key: 'status', label: 'Status', render: (w) => <Badge>{w.status}</Badge> },
            ]}
          />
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
