import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Paperclip, Printer, Pencil, Trash2, X, Check, Image as ImageIcon } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { GATE_STATUS_LABELS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Loading, Modal, Textarea, Timeline, fmtDate, fmtDateTime, inr } from '../components/ui.jsx'
import { ImagePreviewModal } from './CameraCapture.jsx'

export function PassDetailModal({ passId, open, onClose, onChanged }) {
  const { user, can, toast } = useAuth()
  const { data: p, error, reload, setData } = useApi(open && passId ? `/gate-passes/${passId}` : null)
  const [remarks, setRemarks] = useState('')
  const [delOpen, setDelOpen] = useState(false)
  const [delReason, setDelReason] = useState('')
  const [reviseOpen, setReviseOpen] = useState(false)
  const [revisedDate, setRevisedDate] = useState('')
  const [reviseRemarks, setReviseRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)

  if (!open || !passId) return null

  const canDecide = can('approvals') && p && p.status === 'Pending' && !p.deletedAt && (p.requester.id !== user.id || user.role === 'admin')

  const decide = async (decision) => {
    if (decision === 'Rejected' && !remarks.trim()) return toast('Remarks are required to reject', 'error')
    setBusy(true)
    try {
      setData(await api.post(`/gate-passes/${p.id}/decision`, { decision, remarks: remarks.trim() || null }))
      toast(`${p.passNo} ${decision.toLowerCase()} — requester notified`)
      setRemarks('')
      if (onChanged) onChanged()
    } catch (err) {
      toast(err.message, 'error')
      reload()
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!delReason.trim()) return toast('Reason for deletion is mandatory', 'error')
    try {
      await api.del(`/gate-passes/${p.id}`, { reason: delReason.trim() })
      setDelOpen(false)
      toast(`${p.passNo} deleted — recorded in audit log`)
      reload()
      if (onChanged) onChanged()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const reviseReturnDate = async () => {
    if (!revisedDate) return toast('New date is required', 'error')
    setBusy(true)
    try {
      setData(await api.post(`/gate-passes/${p.id}/revise-date`, { revisedDate, remarks: reviseRemarks.trim() || undefined }))
      toast('Return date revised and pass sent for re-approval')
      setReviseOpen(false)
      if (onChanged) onChanged()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        title={p ? `Gate Pass: ${p.passNo}` : 'Gate Pass Details'}
        onClose={onClose}
        wide
        footer={
          p ? (
            <div className="flex flex-wrap items-center justify-between gap-3 w-full">
              <div className="text-xs text-slate-500">
                Raised by <span className="font-semibold text-slate-700">{p.requester.name}</span> on {fmtDateTime(p.createdAt)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/pass/${p.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 hover:text-brand-800 transition"
                >
                  <ExternalLink size={14} /> Open Full Page
                </Link>
                {p.status === 'Approved' && !p.deletedAt && (
                  <Button size="sm" tone="secondary" icon={Printer} onClick={() => window.open(`#/pass/${p.id}`, '_blank')}>
                    Print / PDF
                  </Button>
                )}
                {p.type === 'RGP' && p.status === 'Approved' && !p.deletedAt && p.requester.id === user.id && (
                  <Button size="sm" tone="secondary" icon={Pencil} onClick={() => setReviseOpen(true)}>
                    Revise Date
                  </Button>
                )}
                {can('direct') && !p.deletedAt && (
                  <Button size="sm" tone="danger" icon={Trash2} onClick={() => setDelOpen(true)}>
                    Delete
                  </Button>
                )}
                <Button size="sm" tone="secondary" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !p ? (
          <Loading />
        ) : (
          <div className="space-y-5">
            {p.deletedAt && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                Deleted on {fmtDateTime(p.deletedAt)}. Reason: <b>{p.deleteReason}</b>. This pass is not valid for movement.
              </div>
            )}
            {p.status === 'Rejected' && !p.deletedAt && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                Rejected by {p.approvedBy}: “{p.decisionRemarks}”
              </div>
            )}

            {/* Header info banner */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-[11px] font-bold tracking-wider uppercase text-slate-400">Mars International India Pvt. Ltd.</div>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900">{p.typeLabel}</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge>{p.deletedAt ? 'Deleted' : p.status}</Badge>
                  {p.isDirectEntry && <Badge tone="Direct">Direct Entry</Badge>}
                  <Badge tone="info">{p.direction}</Badge>
                  {p.gateStatus !== 'NotReady' && <Badge tone="neutral">Gate: {GATE_STATUS_LABELS[p.gateStatus]}</Badge>}
                </div>
              </div>

              {p.status === 'Approved' && !p.deletedAt && p.type !== 'STORE' && (
                <div className="flex flex-col items-center rounded-xl bg-white p-2 border border-slate-200 shadow-2xs">
                  <QRCodeSVG value={`GPMS:${p.passNo}`} size={76} />
                  <span className="mt-1 text-[10px] text-slate-400 font-medium">Scan at gate</span>
                </div>
              )}
            </div>

            {/* Pass details summary */}
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Pass Particulars</div>
              <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
                {[
                  [p.type === 'STORE' ? 'Movement' : 'Party / Vendor', p.partyName],
                  p.vendor && ['GSTIN', p.vendor.gstin],
                  ['Department', p.department],
                  ['Purpose', p.purpose],
                  p.type === 'RGP' && ['Expected Return', fmtDate(p.expectedReturnDate)],
                  p.type === 'RGP' && p.revisedReturnDate && ['Revised Return', fmtDate(p.revisedReturnDate)],
                  p.type === 'RGP' && ['Returned On', p.returnedAt ? fmtDateTime(p.returnedAt) : 'Not yet returned'],
                  p.type === 'INWARD' && ['PO / Reference', p.poNumber],
                  p.type === 'INWARD' && ['Inward Date', fmtDate(p.inwardDate)],
                  p.type === 'STORE' && ['Movement Type', p.movementType],
                  p.type !== 'STORE' && ['Vehicle No.', p.vehicleNo],
                  ['Driver', p.driverName],
                  [p.type === 'SCRAP' ? 'DC / Invoice No.' : 'Invoice No.', p.invoiceNo],
                  p.sealNo && ['Seal No.', p.sealNo],
                  p.despatchedThrough && ['Despatched through', p.despatchedThrough],
                  p.lrRrNo && ['LR / RR No.', p.lrRrNo],
                  p.freightAmount != null && ['Freight', `${p.freightTerms} · ${inr(p.freightAmount)}`],
                  p.noOfPackages != null && ['Packages', p.noOfPackages],
                  ['Approved by', p.status === 'Approved' ? `${p.approvedBy}${p.decidedAt ? ` · ${fmtDateTime(p.decidedAt)}` : ''}` : '—'],
                  p.weighments.length > 0 && ['Weighbridge', p.weighments.map((w) => `${w.slipNo}: net ${w.net} kg (${w.status})`).join('; ')],
                ]
                  .filter(Boolean)
                  .map(([k, v]) => (
                    <div key={k} className="border-b border-slate-50 pb-1.5">
                      <dt className="text-slate-400 font-medium">{k}</dt>
                      <dd className="font-semibold text-slate-800 mt-0.5">{v || '—'}</dd>
                    </div>
                  ))}
              </dl>
            </div>

            {/* Material items table */}
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="bg-slate-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                Material Items
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/50 text-slate-500 font-semibold">
                      <th className="px-4 py-2">#</th>
                      <th>Description</th>
                      <th>Unit</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Approx Value</th>
                      <th className="px-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {p.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-4 py-2 font-mono text-slate-400">{it.lineNo}</td>
                        <td className="font-medium text-slate-800">{it.description}</td>
                        <td>{it.uom}</td>
                        <td className="text-right font-mono font-medium">{it.quantity}</td>
                        <td className="text-right font-mono">{inr(it.approxValue)}</td>
                        <td className="px-4 text-slate-500">{it.remarks || '—'}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/70 font-semibold">
                      <td colSpan={4} className="px-4 py-2 text-right">Total Approx Value:</td>
                      <td className="text-right font-bold text-slate-900">{inr(p.totalValue)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Photos & Attachments */}
            {(p.photo || p.gatePhoto || p.attachments?.length > 0) && (
              <div className="space-y-3">
                {(p.photo || p.gatePhoto) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {p.photo && (
                      <div className="rounded-xl border border-slate-200 p-3">
                        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Request / Material Photo</div>
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: p.photo, title: `Material Snapshot: ${p.passNo}` })}
                          className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition text-left"
                        >
                          <img src={p.photo} alt="Material" className="h-32 w-full object-cover" />
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] text-white">Zoom</span>
                        </button>
                      </div>
                    )}
                    {p.gatePhoto && (
                      <div className="rounded-xl border border-slate-200 p-3">
                        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Gate Verification Photo</div>
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: p.gatePhoto, title: `Gate Verification Photo: ${p.passNo}` })}
                          className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition text-left"
                        >
                          <img src={p.gatePhoto} alt="Gate Snapshot" className="h-32 w-full object-cover" />
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] text-white">Zoom</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {p.attachments?.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Attached Documents</div>
                    <div className="flex flex-wrap gap-2">
                      {p.attachments.map((a) => (
                        <button
                          key={a.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                          onClick={() => api.download(`/gate-passes/${p.id}/attachments/${a.id}`, a.name).catch((e) => toast(e.message, 'error'))}
                        >
                          <Paperclip size={13} /> {a.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Decision card if user has approvals permission */}
            {canDecide && (
              <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Your Approval Decision</div>
                <Field label="Decision Remarks" hint="Optional for approval, required for rejection">
                  <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </Field>
                <div className="mt-3 flex gap-2 justify-end">
                  <Button tone="secondary" icon={X} className="text-rose-600" disabled={busy} onClick={() => decide('Rejected')}>
                    Reject Pass
                  </Button>
                  <Button tone="success" icon={Check} disabled={busy} onClick={() => decide('Approved')}>
                    Approve Pass
                  </Button>
                </div>
              </div>
            )}

            {/* Approval timeline */}
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Approval Timeline</div>
              <Timeline items={p.timeline} />
            </div>
          </div>
        )}
      </Modal>

      {/* Sub-modals for delete and revision */}
      <Modal
        open={delOpen}
        title={`Delete ${p?.passNo}?`}
        onClose={() => setDelOpen(false)}
        footer={
          <>
            <Button tone="secondary" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button tone="danger" onClick={remove}>Delete Gate Pass</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">This is a soft delete: the record is kept, marked invalid for gate movement, and the action is written to the audit log.</p>
        <Field label="Reason for Deletion" required><Textarea value={delReason} onChange={(e) => setDelReason(e.target.value)} /></Field>
      </Modal>

      <Modal
        open={reviseOpen}
        title="Revise Return Date"
        onClose={() => setReviseOpen(false)}
        footer={
          <>
            <Button tone="secondary" onClick={() => setReviseOpen(false)}>Cancel</Button>
            <Button onClick={reviseReturnDate} disabled={busy}>Revise & Re-submit</Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-slate-600">Revising the return date will put this gate pass back into <strong className="text-slate-800">Pending</strong> status. It will require approval again before any movement can happen.</p>
        <Field label="New Tentative Return Date" required>
          <input type="date" value={revisedDate} onChange={(e) => setRevisedDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        </Field>
        <Field label="Reason for Revision" className="mt-3">
          <Textarea value={reviseRemarks} onChange={(e) => setReviseRemarks(e.target.value)} placeholder="Why is the return date being changed?" />
        </Field>
      </Modal>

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

