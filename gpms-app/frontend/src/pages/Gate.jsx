import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, LogIn, LogOut, ScanLine, Undo2, XCircle, Camera, Calendar, Filter, X } from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { GATE_STATUS_LABELS } from '../constants.js'
import { Badge, Button, Card, Field, Input, Loading, PageHeader, Table, fmtDate, fmtDateTime, inr } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'

// Security verification: look up a pass (typed or scanned from its QR), confirm it is approved,
// verify the seal number for sealed outward loads, then record the movement.
export default function Gate() {
  const { toast } = useAuth()
  const [q, setQ] = useState('')
  const [p, setP] = useState(null)
  const [seal, setSeal] = useState('')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState('')
  const [returnedQty, setReturnedQty] = useState('')
  const [returnVehicleNo, setReturnVehicleNo] = useState('')
  const [returnDriverName, setReturnDriverName] = useState('')
  const [selectedPreset, setSelectedPreset] = useState('')
  const [returnBanner, setReturnBanner] = useState(null)
  const [sealError, setSealError] = useState('')
  const [busy, setBusy] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const awaiting = useApi('/gate-passes?gateStatus=AwaitingGate,Exited&status=Approved&limit=200')

  const open = async (term) => {
    setSeal('')
    setNote('')
    setPhoto('')
    setReturnedQty('')
    setReturnVehicleNo('')
    setReturnDriverName('')
    setSelectedPreset('')
    setReturnBanner(null)
    setSealError('')
    try {
      const loaded = await api.get(`/gate-passes/lookup?q=${encodeURIComponent(term)}`)
      setP(loaded)
      if (loaded.type === 'RGP' && loaded.gateStatus === 'Exited' && loaded.rgpSummary) {
        setReturnedQty(String(loaded.rgpSummary.balanceQty ?? ''))
      }
    } catch (err) {
      setP(null)
      toast(err.message, 'error')
    }
  }

  const record = async (action) => {
    setBusy(true)
    setSealError('')
    try {
      const payload = {
        action,
        sealNo: seal || undefined,
        remarks: note || undefined,
        photo: photo || undefined,
      }
      if (action === 'return') {
        const qtyNum = Number(returnedQty)
        if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
          toast('Please enter a valid returned quantity greater than 0', 'error')
          setBusy(false)
          return
        }
        payload.returnedQty = qtyNum
        if (returnVehicleNo.trim()) payload.vehicleNo = returnVehicleNo.trim()
        if (returnDriverName.trim()) payload.driverName = returnDriverName.trim()
      }
      const updated = await api.post(`/gate-passes/${p.id}/gate`, payload)
      setP(updated)
      setPhoto('')
      setNote('')
      if (action === 'return' && updated.returnVerification) {
        setReturnBanner(updated.returnVerification)
        toast(updated.returnVerification.message, updated.returnVerification.closed ? 'info' : 'warn')
        setReturnedQty(updated.gateStatus === 'Exited' && updated.rgpSummary ? String(updated.rgpSummary.balanceQty) : '')
        setReturnVehicleNo('')
        setReturnDriverName('')
        setSelectedPreset('')
      } else {
        setReturnBanner(null)
        toast(`${updated.passNo}: ${GATE_STATUS_LABELS[updated.gateStatus]} recorded`)
      }
      awaiting.reload()
    } catch (err) {
      if (/seal/i.test(err.message)) setSealError(err.message)
      else toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const valid = p && p.status === 'Approved' && !p.deletedAt
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const rows = (awaiting.data?.data || [])
    .filter((x) => x.gateStatus === 'AwaitingGate' || (x.type === 'RGP' && x.gateStatus === 'Exited'))
    .filter((x) => {
      const returnDate = x.revisedReturnDate || x.expectedReturnDate
      const dStr = x.gateStatus === 'Exited' ? returnDate : (x.decidedAt || x.createdAt)
      if (!dStr) return true
      const dObj = new Date(dStr)
      const d = new Date(dObj.getTime() - dObj.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
      if (fromDate && d < fromDate) return false
      if (toDate && d > toDate) return false
      return true
    })
  const done = p && (['Returned', 'Entered'].includes(p.gateStatus) || (p.gateStatus === 'Exited' && p.type !== 'RGP'))

  return (
    <>
      <PageHeader crumbs={['Security', 'Gate Entry / Exit']} title="Gate Entry / Exit Verification" subtitle="Scan the QR on the gate pass or type the pass / vehicle number." />
      <div className="flex flex-col gap-6">
        <div className="w-full space-y-6">
          <Card title="Verify Gate Pass" className="w-full">
            <form onSubmit={(e) => { e.preventDefault(); q.trim() && open(q.trim()) }} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input autoFocus placeholder="e.g. NRGP-2026-0001 or TS08CD1122" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Gate pass or vehicle number" className="flex-1" />
              <Button icon={ScanLine} type="submit" className="shrink-0 w-full sm:w-auto px-6">Verify</Button>
            </form>
            <p className="mt-2 text-xs text-slate-400">USB / Bluetooth QR scanners type the code into this box automatically.</p>
          </Card>

          {p && (
            <Card className="w-full">
              <div className={`flex items-start gap-3 rounded-xl p-4 ${valid ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                {valid ? <CheckCircle2 size={24} className="shrink-0 mt-0.5" /> : <XCircle size={24} className="shrink-0 mt-0.5" />}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm sm:text-base leading-snug">{valid ? 'VALID — Approved gate pass' : p.deletedAt ? 'INVALID — Pass deleted' : `NOT ALLOWED — Status: ${p.status}`}</div>
                  <div className="text-xs sm:text-sm text-slate-600 mt-0.5 break-all">{p.passNo} · {p.typeLabel}</div>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-1 gap-y-2.5 sm:grid-cols-2 sm:gap-x-4 text-sm">
                <div className="flex flex-col sm:contents">
                  <dt className="text-xs sm:text-sm font-medium text-slate-500">Party</dt>
                  <dd className="text-slate-800 break-words">{p.partyName || '—'}</dd>
                </div>
                <div className="flex flex-col sm:contents">
                  <dt className="text-xs sm:text-sm font-medium text-slate-500">Vehicle</dt>
                  <dd className="font-semibold text-slate-900 break-words">{p.vehicleNo || '—'}</dd>
                </div>
                <div className="flex flex-col sm:contents">
                  <dt className="text-xs sm:text-sm font-medium text-slate-500">Driver</dt>
                  <dd className="text-slate-800 break-words">{p.driverName || '—'}</dd>
                </div>
                <div className="flex flex-col sm:contents">
                  <dt className="text-xs sm:text-sm font-medium text-slate-500">Value amount</dt>
                  <dd className="font-medium text-slate-900">{inr(p.items.reduce((acc, i) => acc + Number(i.approxValue || 0), 0))}</dd>
                </div>
                {p.type === 'RGP' && (
                  <div className="flex flex-col sm:contents">
                    <dt className="text-xs sm:text-sm font-medium text-slate-500">Expected return</dt>
                    <dd className="text-slate-800">{fmtDate(p.revisedReturnDate || p.expectedReturnDate)}</dd>
                  </div>
                )}
                <div className="flex flex-col sm:contents">
                  <dt className="text-xs sm:text-sm font-medium text-slate-500">Gate status</dt>
                  <dd className="pt-0.5"><Badge tone="neutral">{GATE_STATUS_LABELS[p.gateStatus]}</Badge></dd>
                </div>
                {p.gatePhoto && (
                  <div className="flex flex-col sm:contents">
                    <dt className="text-xs sm:text-sm font-medium text-slate-500">Gate Photo</dt>
                    <dd>
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto({ src: p.gatePhoto, title: `Gate Verification Photo: ${p.passNo}` })}
                        className="text-xs font-semibold text-brand-600 hover:underline inline-flex items-center gap-1.5 py-0.5"
                      >
                        <Camera size={14} /> View Captured Photo
                      </button>
                    </dd>
                  </div>
                )}
              </dl>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <Link to={`/pass/${p.id}`} className="text-xs font-medium text-brand-600 hover:underline">View full pass details →</Link>
              </div>

              {returnBanner && (
                <div
                  className={`mt-4 rounded-xl border p-3.5 text-sm ${
                    returnBanner.varianceStatus === 'LESS'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : returnBanner.varianceStatus === 'MORE'
                      ? 'border-sky-200 bg-sky-50 text-sky-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <div className="font-semibold">
                    {returnBanner.varianceStatus === 'LESS'
                      ? 'Partial Return — RGP Remains Open'
                      : returnBanner.varianceStatus === 'MORE'
                      ? 'Excess Quantity Verified — RGP Closed'
                      : 'Exact Quantity Verified — RGP Closed'}
                  </div>
                  <div className="text-xs mt-0.5">{returnBanner.message}</div>
                </div>
              )}

              {valid && !done && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  {p.sealNo && p.gateStatus === 'AwaitingGate' && (
                    <Field label="Seal No. on vehicle" required hint="Type the seal number you see on the vehicle"><Input value={seal} onChange={(e) => { setSeal(e.target.value); setSealError('') }} /></Field>
                  )}
                  {sealError && (
                    <div className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800" role="alert"><AlertTriangle size={18} className="shrink-0" /> {sealError}. Approvers have been alerted.</div>
                  )}

                  {p.type === 'RGP' && p.gateStatus === 'Exited' && p.rgpSummary && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">RGP Return Quantity Verification</span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Balance Remaining: {p.rgpSummary.balanceQty}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="text-[11px] text-slate-500">Outward Qty</div>
                          <div className="text-sm font-bold text-slate-900">{p.rgpSummary.totalOutwardQty}</div>
                        </div>
                        <div className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="text-[11px] text-slate-500">Returned So Far</div>
                          <div className="text-sm font-bold text-slate-900">{p.rgpSummary.totalReturnedQty}</div>
                        </div>
                        <div className="rounded-lg bg-white border border-slate-200 p-2">
                          <div className="text-[11px] text-slate-500">Remaining</div>
                          <div className="text-sm font-bold text-amber-700">{p.rgpSummary.balanceQty}</div>
                        </div>
                      </div>

                      {p.rgpReturns?.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase">Previous Return Trips</div>
                          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white text-xs">
                            {p.rgpReturns.map((r) => (
                              <div key={r.id} className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-slate-800">
                                  Trip #{r.tripNo}: Received <strong>{r.returnedQty}</strong> (Bal: {r.balanceQty})
                                  {(r.vehicleNo || r.driverName) && (
                                    <span className="text-slate-500 font-normal"> · {[r.vehicleNo, r.driverName].filter(Boolean).join(' / ')}</span>
                                  )}
                                </span>
                                <span className="text-slate-500">{fmtDateTime(r.createdAt)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {(() => {
                        const rawPresets = [
                          ...(p.rgpReturns || []).map((r) => ({
                            label: `Trip #${r.tripNo} — ${r.vehicleNo || 'No Vehicle'} · ${r.driverName || 'No Driver'}`,
                            vehicleNo: r.vehicleNo || '',
                            driverName: r.driverName || '',
                          })),
                          ...(p.vehicleNo || p.driverName
                            ? [{
                                label: `Outward / 1st Pass — ${p.vehicleNo || 'No Vehicle'} · ${p.driverName || 'No Driver'}`,
                                vehicleNo: p.vehicleNo || '',
                                driverName: p.driverName || '',
                              }]
                            : []),
                        ]
                        const seen = new Set()
                        const presets = rawPresets.filter((item) => {
                          const key = `${item.vehicleNo}|${item.driverName}`
                          if (seen.has(key) || (!item.vehicleNo && !item.driverName)) return false
                          seen.add(key)
                          return true
                        })
                        const fallbackVehicle = p.rgpReturns?.[0]?.vehicleNo || p.vehicleNo || ''
                        const fallbackDriver = p.rgpReturns?.[0]?.driverName || p.driverName || ''

                        return (
                          <div className="space-y-2.5 pt-1">
                            {presets.length > 0 && (
                              <Field
                                label="Auto-Fill Vehicle & Driver (if same as earlier trip)"
                                hint="Select an already used truck/driver to auto-fill, or enter new details below. Leaving blank uses Trip #1 / Outward details."
                              >
                                <select
                                  value={selectedPreset}
                                  onChange={(e) => {
                                    const idx = e.target.value
                                    setSelectedPreset(idx)
                                    if (idx === '') return
                                    const chosen = presets[Number(idx)]
                                    if (chosen) {
                                      setReturnVehicleNo(chosen.vehicleNo)
                                      setReturnDriverName(chosen.driverName)
                                    }
                                  }}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-2xs focus:border-brand-500 focus:outline-none"
                                >
                                  <option value="">-- Select saved vehicle &amp; driver (optional) --</option>
                                  {presets.map((pr, idx) => (
                                    <option key={`${pr.vehicleNo}-${pr.driverName}-${idx}`} value={String(idx)}>
                                      {pr.label}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <Field label="Return Vehicle No.">
                                <Input
                                  placeholder={fallbackVehicle ? `Default: ${fallbackVehicle}` : 'e.g. TS-17-AO-2820'}
                                  value={returnVehicleNo}
                                  onChange={(e) => { setReturnVehicleNo(e.target.value); setSelectedPreset('') }}
                                />
                              </Field>
                              <Field label="Return Driver Name">
                                <Input
                                  placeholder={fallbackDriver ? `Default: ${fallbackDriver}` : 'Driver name'}
                                  value={returnDriverName}
                                  onChange={(e) => { setReturnDriverName(e.target.value); setSelectedPreset('') }}
                                />
                              </Field>
                            </div>
                          </div>
                        )
                      })()}

                      <Field
                        label="Quantity Returned Now (Total Goods)"
                        required
                        hint="Verify physical goods count. RGP closes only when remaining balance reaches 0."
                      >
                        <Input
                          type="number"
                          step="any"
                          min="0.001"
                          placeholder={`Enter quantity (remaining: ${p.rgpSummary.balanceQty})`}
                          value={returnedQty}
                          onChange={(e) => setReturnedQty(e.target.value)}
                        />
                      </Field>

                      {Number(returnedQty) > 0 && (() => {
                        const qty = Number(returnedQty)
                        const rem = Number(p.rgpSummary.balanceQty || 0)
                        if (qty < rem) {
                          return (
                            <div className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2">
                              <strong>Less than balance:</strong> {Number((rem - qty).toFixed(3))} will remain pending. RGP will stay <strong>OPEN</strong> for the next return trip.
                            </div>
                          )
                        }
                        if (qty > rem) {
                          return (
                            <div className="text-xs rounded-lg bg-sky-50 border border-sky-200 text-sky-800 px-3 py-2">
                              <strong>More than outward qty:</strong> +{Number((qty - rem).toFixed(3))} extra received. Balance will be 0 and RGP will be <strong>CLOSED</strong>.
                            </div>
                          )
                        }
                        return (
                          <div className="text-xs rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2">
                            <strong>Exact match:</strong> Balance will be 0 and RGP will be <strong>CLOSED</strong>.
                          </div>
                        )
                      })()}
                    </div>
                  )}

                  <Field label={p.direction === 'Inward' ? 'Security Verification Notes (optional)' : 'Security remarks'}>
                    <Input
                      placeholder={p.direction === 'Inward' ? 'Optional goods verification or entry notes...' : 'Optional security notes...'}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                  
                  <div className="pt-2">
                    <CameraCapture
                      label="Gate Vehicle / Consignment Snapshot"
                      value={photo}
                      onChange={setPhoto}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-2">
                    {p.direction === 'Outward' && p.gateStatus === 'AwaitingGate' && <Button icon={LogOut} disabled={busy || (p.sealNo && !seal)} onClick={() => record('exit')} className="w-full sm:w-auto">Allow Exit</Button>}
                    {p.direction === 'Inward' && p.gateStatus === 'AwaitingGate' && <Button icon={LogIn} disabled={busy} onClick={() => record('enter')} className="w-full sm:w-auto">Allow Entry</Button>}
                    {p.type === 'RGP' && p.gateStatus === 'Exited' && (
                      <Button
                        tone="success"
                        icon={Undo2}
                        disabled={busy || !(Number(returnedQty) > 0)}
                        onClick={() => record('return')}
                        className="w-full sm:w-auto"
                      >
                        {p.rgpSummary && Number(returnedQty) > 0 && Number(returnedQty) < Number(p.rgpSummary.balanceQty || 0)
                          ? 'Record Partial Return (Keep Open)'
                          : 'Verify Qty & Close RGP'}
                      </Button>
                    )}
                  </div>
                </div>
              )}
              {done && <p className="mt-4 text-sm text-slate-500">Movement completed.</p>}
            </Card>
          )}
        </div>

        <Card 
          title="Expected at the Gate" 
          actions={
            <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto">
              <label className="flex items-center gap-1 text-slate-500 font-medium flex-1 sm:flex-initial min-w-[120px]">
                <span className="text-[11px] shrink-0">From</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full sm:w-auto min-w-0 rounded-lg border border-slate-200 bg-slate-50/80 px-2 py-1 text-[11px] sm:text-xs text-slate-700 shadow-2xs focus:border-brand-500 focus:bg-white focus:outline-none"
                  title="From date"
                />
              </label>
              <label className="flex items-center gap-1 text-slate-500 font-medium flex-1 sm:flex-initial min-w-[120px]">
                <span className="text-[11px] shrink-0">To</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full sm:w-auto min-w-0 rounded-lg border border-slate-200 bg-slate-50/80 px-2 py-1 text-[11px] sm:text-xs text-slate-700 shadow-2xs focus:border-brand-500 focus:bg-white focus:outline-none"
                  title="To date"
                />
              </label>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => { setFromDate(''); setToDate('') }}
                  className="inline-flex items-center justify-center rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition shrink-0"
                  title="Clear date filters"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          } 
          className="w-full min-w-0" 
          pad={false}
        >
          {!awaiting.data ? (
            <Loading />
          ) : (
            <>
              {/* Mobile Card View (< sm) */}
              <div className="block sm:hidden divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-400">
                    No approved passes waiting
                  </div>
                ) : (
                  rows.map((x, idx) => {
                    const isExited = x.gateStatus === 'Exited'
                    const rd = x.revisedReturnDate || x.expectedReturnDate
                    const isOverdue = isExited && rd && rd < new Date().toISOString().slice(0, 10)
                    return (
                      <div
                        key={x.id}
                        onClick={() => { setQ(x.passNo); open(x.passNo) }}
                        className={`p-4 active:bg-slate-100 transition cursor-pointer flex flex-col gap-2.5 ${
                          idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-brand-700 tracking-tight">
                            {x.passNo}
                          </span>
                          <Badge tone={isExited ? 'info' : x.direction === 'Inward' ? 'Approved' : 'Pending'}>
                            {isExited ? 'Return (RGP)' : x.direction === 'Inward' ? 'Entry' : 'Exit'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate" title={x.partyName}>
                            {x.partyName || '—'}
                          </span>
                          {x.vehicleNo && (
                            <span className="font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                              {x.vehicleNo}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100/80">
                          <span>Due:</span>
                          {isExited ? (
                            <span className={isOverdue ? 'font-semibold text-rose-600' : 'font-medium'}>
                              {fmtDate(rd)} {isOverdue && '(Overdue)'}
                            </span>
                          ) : (
                            <span>{fmtDateTime(x.decidedAt || x.createdAt)}</span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Desktop Table View (>= sm) */}
              <div className="hidden sm:block">
                <Table
                  rows={rows}
                  empty="No approved passes waiting"
                  onRowClick={(x) => { setQ(x.passNo); open(x.passNo) }}
                  columns={[
                    { key: 'passNo', label: 'Pass No.', render: (x) => <span className="font-semibold text-brand-700 whitespace-nowrap">{x.passNo}</span> },
                    { key: 'vehicleNo', label: 'Vehicle', render: (x) => <span className="font-medium whitespace-nowrap">{x.vehicleNo || '—'}</span> },
                    { key: 'partyName', label: 'Party', render: (x) => <span className="max-w-[160px] truncate block" title={x.partyName}>{x.partyName || '—'}</span> },
                    { key: 'dir', label: 'Expected', render: (x) => (
                      <Badge tone={x.gateStatus === 'Exited' ? 'info' : x.direction === 'Inward' ? 'Approved' : 'Pending'}>
                        {x.gateStatus === 'Exited' ? 'Return (RGP)' : x.direction === 'Inward' ? 'Entry' : 'Exit'}
                      </Badge>
                    )},
                    {
                      key: 'due',
                      label: 'Due',
                      render: (x) => {
                        if (x.gateStatus === 'Exited') {
                          const rd = x.revisedReturnDate || x.expectedReturnDate
                          return <span className={rd < new Date().toISOString().slice(0, 10) ? 'font-medium text-rose-600 whitespace-nowrap' : 'whitespace-nowrap'}>{fmtDate(rd)}</span>
                        }
                        return <span className="whitespace-nowrap">{fmtDateTime(x.decidedAt || x.createdAt)}</span>
                      }
                    },
                  ]}
                />
              </div>
            </>
          )}
        </Card>
      </div>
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
