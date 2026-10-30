import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Check, CheckCheck, X, Camera, User, Paperclip } from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Card, ErrorState, Field, Loading, PageHeader, Tabs, Textarea, Timeline, fmtDateTime, inr } from '../components/ui.jsx'
import { ImagePreviewModal } from '../components/CameraCapture.jsx'

const timeAgo = (iso) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hrs ago` : `${Math.round(m / 1440)} days ago`
}

function DecisionButtons({ onDecide, busy }) {
  const [remarks, setRemarks] = useState('')
  return (
    <>
      <Field label="Remarks (optional for approval, required for rejection)" className="mt-4">
        <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button tone="secondary" icon={X} className="text-rose-600" disabled={busy} onClick={() => onDecide('Rejected', remarks, () => setRemarks(''))}>Reject</Button>
        <Button tone="success" icon={Check} disabled={busy} onClick={() => onDecide('Approved', remarks, () => setRemarks(''))}>Approve</Button>
      </div>
    </>
  )
}

function PassQueue({ onChanged, onPreview, q = '' }) {
  const { user, toast } = useAuth()
  const [tab, setTab] = useState('Pending')
  const [selectedId, setSelectedId] = useState(null)
  const [checked, setChecked] = useState([])
  const [busy, setBusy] = useState(false)
  const list = useApi(`/gate-passes${qs({ status: tab, q: q.trim() || undefined, limit: 200 })}`)
  const rows = list.data?.data || []
  const selected = rows.find((p) => p.id === selectedId) || rows[0]
  const detail = useApi(selected ? `/gate-passes/${selected.id}` : null)
  const mine = (p) => p.requester.id === user.id

  const decide = async (decision, remarks, clear) => {
    if (decision === 'Rejected' && !remarks.trim()) return toast('Remarks are required to reject a request', 'error')
    setBusy(true)
    try {
      await api.post(`/gate-passes/${selected.id}/decision`, { decision, remarks: remarks.trim() || null })
      toast(`${selected.passNo} ${decision.toLowerCase()} — requester notified`)
      clear()
      setSelectedId(null)
      list.reload()
      onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const bulk = async () => {
    setBusy(true)
    try {
      await api.post('/gate-passes/decisions/bulk', { ids: checked })
      toast(`${checked.length} request(s) approved`)
      setChecked([])
      list.reload()
      onChanged()
    } catch (err) {
      toast(`${err.message}. No requests were approved.`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const counts = list.data?.counts || {}
  const allEligibleIds = rows.filter((p) => !(mine(p) && user.role !== 'admin')).map((p) => p.id)
  const isAllChecked = allEligibleIds.length > 0 && allEligibleIds.every((id) => checked.includes(id))

  const toggleSelectAll = () => {
    if (isAllChecked) {
      setChecked([])
    } else {
      setChecked(allEligibleIds)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3 min-w-0" pad={false}>
        <div className="border-b border-slate-200 px-4 sm:px-5">
          <Tabs value={tab} onChange={(t) => { setTab(t); setSelectedId(null); setChecked([]) }} tabs={['Pending', 'Approved', 'Rejected'].map((s) => ({ value: s, label: s, count: counts[s] }))} />
        </div>
        {tab === 'Pending' && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                checked={isAllChecked}
                onChange={toggleSelectAll}
                disabled={allEligibleIds.length === 0}
              />
              <span>Select all ({allEligibleIds.length})</span>
            </label>
            <Button
              size="sm"
              tone={checked.length ? 'primary' : 'secondary'}
              icon={CheckCheck}
              disabled={!checked.length || busy}
              onClick={bulk}
              className="text-xs py-1.5 px-3"
            >
              Bulk Approve{checked.length ? ` (${checked.length})` : ''}
            </Button>
          </div>
        )}
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <Loading /> : rows.length === 0 && <div className="p-10 text-center text-sm text-slate-400">Nothing here 🎉</div>}
        {rows.map((p) => (
          <div key={p.id} onClick={() => setSelectedId(p.id)} className={`flex cursor-pointer items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 last:border-0 ${selected?.id === p.id ? 'bg-brand-50/60' : 'hover:bg-slate-50'}`}>
            {tab === 'Pending' && (
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                disabled={mine(p) && user.role !== 'admin'}
                title={mine(p) && user.role !== 'admin' ? 'You cannot approve your own request' : ''}
                checked={checked.includes(p.id)}
                onClick={(e) => e.stopPropagation()}
                onChange={() => setChecked((c) => (c.includes(p.id) ? c.filter((x) => x !== p.id) : [...c, p.id]))}
                aria-label={`Select ${p.passNo}`}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-slate-800">{p.passNo}</div>
              <div className="truncate text-xs text-slate-500">{p.requester.name} · {p.partyName} · {inr(p.totalValue)}</div>
            </div>
            <div className="text-right">
              <Badge>{p.status}</Badge>
              <div className="mt-1 text-xs text-slate-400">{timeAgo(p.createdAt)}</div>
            </div>
          </div>
        ))}
      </Card>

      <div className="lg:col-span-2">
        {!selected ? (
          <Card><div className="py-10 text-center text-sm text-slate-400">Select a request to review</div></Card>
        ) : !detail.data ? (
          <Card><Loading /></Card>
        ) : (
          <Card title={detail.data.passNo} actions={<Badge>{detail.data.status}</Badge>}>
            {(detail.data.photo || detail.data.gatePhoto) && (
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                {detail.data.photo && (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">Requested Photo</div>
                    <button
                      type="button"
                      onClick={() => onPreview({ src: detail.data.photo, title: `Pass Request Photo: ${detail.data.passNo}` })}
                      className="group relative block w-full bg-slate-900/5 text-left"
                    >
                      <img src={detail.data.photo} alt="Request Snapshot" className="h-32 w-full object-cover" />
                      <span className="absolute bottom-1.5 right-1.5 rounded-lg bg-slate-900/75 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">Click to expand</span>
                    </button>
                  </div>
                )}
                {detail.data.gatePhoto && (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100">Gate Verification Photo</div>
                    <button
                      type="button"
                      onClick={() => onPreview({ src: detail.data.gatePhoto, title: `Gate Verification Photo: ${detail.data.passNo}` })}
                      className="group relative block w-full bg-slate-900/5 text-left"
                    >
                      <img src={detail.data.gatePhoto} alt="Gate Snapshot" className="h-32 w-full object-cover" />
                      <span className="absolute bottom-1.5 right-1.5 rounded-lg bg-slate-900/75 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">Click to expand</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            <dl className="space-y-2 text-sm">
              {[
                ['Type', detail.data.typeLabel],
                ['Requested By', `${detail.data.requester.name}${detail.data.department ? ` (${detail.data.department})` : ''}`],
                [detail.data.type === 'STORE' ? 'Movement' : 'Vendor / Party', detail.data.partyName],
                ['Purpose', detail.data.purpose],
                detail.data.type === 'RGP' && ['Expected Return', detail.data.revisedReturnDate || detail.data.expectedReturnDate],
                detail.data.type === 'INWARD' && ['PO No.', detail.data.poNumber],
                detail.data.type !== 'STORE' && ['Vehicle', detail.data.vehicleNo],
                detail.data.type !== 'RGP' && ['Items', detail.data.items.map((i) => `${i.description} × ${i.quantity} ${i.uom}`).join('; ')],
                ['Amount', inr(detail.data.totalValue)],
              ]
                .filter(Boolean)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right font-medium text-slate-800">{v || '—'}</dd>
                  </div>
                ))}
            </dl>
            {detail.data.attachments?.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Attached Documents</div>
                <div className="flex flex-wrap gap-2">
                  {detail.data.attachments.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 transition"
                      onClick={() => api.download(`/gate-passes/${detail.data.id}/attachments/${a.id}`, a.name).catch((e) => toast(e.message, 'error'))}
                    >
                      <Paperclip size={12} className="text-slate-500" />
                      <span className="truncate max-w-[150px]">{a.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Link to={`/pass/${detail.data.id}`} className="mt-3 inline-block text-xs text-brand-600 hover:underline">View full pass details →</Link>
            <div className="mt-5 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Approval Timeline</div>
            <Timeline items={detail.data.timeline} />
            {detail.data.status === 'Pending' && (mine(detail.data) && user.role !== 'admin' ? <p className="mt-4 text-sm text-slate-500">You raised this request, so another approver must review it.</p> : <DecisionButtons key={detail.data.id} onDecide={decide} busy={busy} />)}
          </Card>
        )}
      </div>
    </div>
  )
}

function VisitorQueue({ onChanged, onPreview, q = '' }) {
  const { toast } = useAuth()
  const list = useApi(`/visitors${qs({ status: 'Pending', q: q.trim() || undefined })}`)
  const [busy, setBusy] = useState(false)
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />
  if (!list.data) return <Loading />
  const decide = (v) => async (decision, remarks, clear) => {
    if (decision === 'Rejected' && !remarks.trim()) return toast('Remarks are required to reject', 'error')
    setBusy(true)
    try {
      await api.post(`/visitors/${v.id}/decision`, { decision, remarks: remarks.trim() || null })
      toast(`Visitor ${v.name} ${decision.toLowerCase()}`)
      clear()
      list.reload()
      onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  if (!list.data.data.length) return <Card><div className="py-8 text-center text-sm text-slate-400">{q ? `No pending visitor requests matching “${q}”` : 'No pending visitor requests'}</div></Card>
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.data.data.map((v) => (
        <Card key={v.id} title={`${v.passNo} — ${v.name}`} actions={v.health.hasFlag ? <Badge tone="Rejected"><AlertTriangle size={12} /> Health flag</Badge> : <Badge tone="Approved">Declaration clear</Badge>}>
          <div className="mb-4 flex items-start gap-4">
            {v.photo ? (
              <button
                type="button"
                onClick={() => onPreview({ src: v.photo, title: `Visitor Photo: ${v.name} (${v.passNo})` })}
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 shadow-sm hover:ring-2 hover:ring-brand-500 transition"
              >
                <img src={v.photo} alt={v.name} className="h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 py-0.5 text-[9px] text-center font-medium text-white">Zoom</span>
              </button>
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 border border-slate-200">
                <User size={32} />
              </div>
            )}
            <dl className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-slate-500 text-xs">Company</dt><dd className="font-medium text-slate-800 text-xs truncate">{v.comingFrom}</dd>
              <dt className="text-slate-500 text-xs">Whom to meet</dt><dd className="font-medium text-slate-800 text-xs truncate">{v.hostName}</dd>
              <dt className="text-slate-500 text-xs">Visit Type</dt><dd className="text-xs font-semibold text-brand-700">{v.visitType || 'General Visit'}</dd>
              <dt className="text-slate-500 text-xs">Purpose</dt><dd className="text-xs truncate">{v.purpose || '—'}</dd>
              <dt className="text-slate-500 text-xs">Contact</dt><dd className="text-xs">{v.contactNo}</dd>
              <dt className="text-slate-500 text-xs">Laptop</dt><dd className="text-xs truncate">{v.laptopDetails || '—'}</dd>
              <dt className="text-slate-500 text-xs">Requested</dt><dd className="text-xs">{fmtDateTime(v.createdAt)}</dd>
            </dl>
          </div>

          {v.visitType === 'Factory Visit' && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
                <span>🏭 Factory Visit Details</span>
                {v.shoeSize && <span className="ml-auto rounded bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Shoe Size: {v.shoeSize}</span>}
              </div>
              {v.ppeRequirements && (
                <div className="text-[11px] text-amber-800">
                  <span className="font-semibold">PPE Required: </span>
                  {Object.entries(v.ppeRequirements)
                    .filter(([_, req]) => req)
                    .map(([item]) => item.replace(/([A-Z])/g, ' $1').replace(/^./, (str) => str.toUpperCase()))
                    .join(', ') || 'Standard plant PPE'}
                </div>
              )}
            </div>
          )}

          {v.health.hasFlag && (
            <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              <b>Declared:</b> {v.health.details} — per GMP rules, inform P&O; entry to production areas should be denied.
            </div>
          )}
          <DecisionButtons onDecide={decide(v)} busy={busy} />
        </Card>
      ))}
    </div>
  )
}

function WeighmentQueue({ onChanged, onPreview, q = '' }) {
  const { toast } = useAuth()
  const list = useApi(`/weighbridge${qs({ status: 'Pending', q: q.trim() || undefined })}`)
  const [busy, setBusy] = useState(false)
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />
  if (!list.data) return <Loading />
  const decide = (w) => async (decision, remarks, clear) => {
    if (decision === 'Rejected' && !remarks.trim()) return toast('Remarks are required to reject', 'error')
    setBusy(true)
    try {
      await api.post(`/weighbridge/${w.id}/decision`, { decision, remarks: remarks.trim() || null })
      toast(`Weighment ${w.slipNo} ${decision.toLowerCase()}`)
      clear()
      list.reload()
      onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  if (!list.data.data.length) return <Card><div className="py-8 text-center text-sm text-slate-400">No pending weighments</div></Card>
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.data.data.map((w) => (
        <Card key={w.id} title={`${w.slipNo} · ${w.gatePassNo}`}>
          <div className="mb-4 flex items-start gap-4">
            {w.photo ? (
              <button
                type="button"
                onClick={() => onPreview({ src: w.photo, title: `Weighment Photo: Slip ${w.slipNo}` })}
                className="group relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 shadow-sm hover:ring-2 hover:ring-brand-500 transition"
              >
                <img src={w.photo} alt={`Slip ${w.slipNo}`} className="h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 py-0.5 text-[9px] text-center font-medium text-white">Scale Photo</span>
              </button>
            ) : (
              <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 border border-slate-200">
                <Camera size={26} />
              </div>
            )}
            <dl className="grid flex-1 grid-cols-2 gap-x-2 gap-y-1 text-sm">
              <dt className="text-slate-500 text-xs">Party</dt><dd className="font-medium text-slate-800 text-xs truncate">{w.partyName || '—'}</dd>
              <dt className="text-slate-500 text-xs">Material</dt><dd className="text-xs truncate">{w.material || '—'}</dd>
              <dt className="text-slate-500 text-xs">Vehicle</dt><dd className="font-semibold text-xs">{w.vehicleNo}</dd>
              <dt className="text-slate-500 text-xs">Gross / Tare</dt><dd className="text-xs">{w.gross} / {w.tare} kg</dd>
              <dt className="text-slate-500 text-xs">Net Weight</dt><dd className="font-bold text-xs text-brand-600">{w.net} kg</dd>
              <dt className="text-slate-500 text-xs">Recorded by</dt><dd className="text-xs">{w.recordedBy}</dd>
            </dl>
          </div>
          <DecisionButtons onDecide={decide(w)} busy={busy} />
        </Card>
      ))}
    </div>
  )
}

export default function Approvals() {
  const { searchQuery } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const kindParam = searchParams.get('tab') || 'passes'
  const kind = ['passes', 'visitors', 'weigh'].includes(kindParam) ? kindParam : 'passes'
  const q = searchQuery || searchParams.get('q') || ''
  const [changes, setChanges] = useState(0)
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const dash = useApi('/dashboard', `${kind}-${changes}`)
  const onChanged = () => setChanges((c) => c + 1)
  const s = dash.data?.stats

  const handleTabChange = (k) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', k)
      return next
    })
  }

  return (
    <>
      <PageHeader crumbs={['Approvals']} title="Pending Approvals" subtitle="Review gate passes, visitor requests and weighments awaiting your decision." />
      <div className="mb-6 flex flex-wrap gap-2 sm:gap-3">
        {[
          ['passes', 'Gate Passes', s?.pendingPasses],
          ['visitors', 'Visitors', s?.pendingVisitors],
          ['weigh', 'Weighbridge', s?.pendingWeighments],
        ].map(([k, l, n]) => (
          <button
            key={k}
            onClick={() => handleTabChange(k)}
            className={`rounded-xl px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all shadow-xs ${
              kind === k
                ? 'bg-brand-600 text-white shadow-brand-600/30 ring-2 ring-brand-600 ring-offset-2 ring-offset-slate-50'
                : 'bg-white text-slate-600 border border-slate-200/60 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {l}
            {n !== undefined ? (
              <span
                className={`ml-1.5 sm:ml-2 inline-flex items-center justify-center rounded-lg px-2 py-0.5 text-[11px] sm:text-xs ${
                  kind === k ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {n}
              </span>
            ) : (
              ''
            )}
          </button>
        ))}
      </div>
      {kind === 'passes' && <PassQueue onChanged={onChanged} onPreview={setPreviewPhoto} q={q} />}
      {kind === 'visitors' && <VisitorQueue onChanged={onChanged} onPreview={setPreviewPhoto} q={q} />}
      {kind === 'weigh' && <WeighmentQueue onChanged={onChanged} onPreview={setPreviewPhoto} q={q} />}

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
