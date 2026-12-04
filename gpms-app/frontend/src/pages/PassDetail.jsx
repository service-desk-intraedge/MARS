import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Paperclip,
  Pencil,
  Printer,
  Trash2,
  X,
  Building2,
  Truck,
  Package,
  Calendar,
  UserCheck,
  ShieldCheck,
  FileText,
  Clock,
  ExternalLink,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Info,
  QrCode
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { GATE_STATUS_LABELS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Loading, Modal, PageHeader, Textarea, Timeline, fmtDate, fmtDateTime, inr } from '../components/ui.jsx'
import { ImagePreviewModal } from '../components/CameraCapture.jsx'

export default function PassDetail() {
  const { id } = useParams()
  const { user, can, toast } = useAuth()
  const navigate = useNavigate()
  const { data: p, error, reload, setData } = useApi(`/gate-passes/${id}`)
  const [remarks, setRemarks] = useState('')
  const [delOpen, setDelOpen] = useState(false)
  const [delReason, setDelReason] = useState('')
  const [reviseOpen, setReviseOpen] = useState(false)
  const [revisedDate, setRevisedDate] = useState('')
  const [reviseRemarks, setReviseRemarks] = useState('')
  const [busy, setBusy] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!p) return <Loading />

  const canDecide = can('approvals') && p.status === 'Pending' && !p.deletedAt && (p.requester.id !== user.id || user.role === 'admin')

  const decide = async (decision) => {
    if (decision === 'Rejected' && !remarks.trim()) return toast('Remarks are required to reject', 'error')
    setBusy(true)
    try {
      setData(await api.post(`/gate-passes/${p.id}/decision`, { decision, remarks: remarks.trim() || null }))
      toast(`${p.passNo} ${decision.toLowerCase()} — requester notified`)
      setRemarks('')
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
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const isOverdue = p.type === 'RGP' && p.expectedReturnDate && !p.returnedAt && new Date(p.expectedReturnDate) < new Date()

  return (
    <div className="w-full max-w-full overflow-hidden">
      <div className="no-print">
        <PageHeader
          crumbs={[p.typeLabel, p.passNo]}
          title={p.passNo}
          subtitle={`${p.typeLabel} · Raised by ${p.requester.name} on ${fmtDateTime(p.createdAt)}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button tone="secondary" icon={ArrowLeft} onClick={() => navigate(-1)}>Back</Button>
              {p.status === 'Approved' && !p.deletedAt && (
                <Button tone="secondary" icon={Printer} onClick={() => window.print()}>Print / PDF</Button>
              )}
              {p.type === 'RGP' && p.status === 'Approved' && !p.deletedAt && p.requester.id === user.id && (
                <Button tone="secondary" icon={Pencil} onClick={() => setReviseOpen(true)}>Revise Date</Button>
              )}
              {p.status === 'Rejected' && !p.deletedAt && p.requester.id === user.id && (
                <Button icon={Pencil} to={`/passes/${p.type}/${p.id}/edit`}>Amend & Resubmit</Button>
              )}
              {can('direct') && !p.deletedAt && (
                <Button tone="danger" icon={Trash2} onClick={() => setDelOpen(true)}>Delete</Button>
              )}
            </div>
          }
        />

        {p.deletedAt && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-800 shadow-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
            <div>
              <span className="font-semibold">This gate pass was deleted</span> on {fmtDateTime(p.deletedAt)}.
              <p className="mt-0.5 text-rose-700">Reason: “{p.deleteReason}”. This pass is void and not valid for gate movement.</p>
            </div>
          </div>
        )}

        {p.status === 'Rejected' && !p.deletedAt && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900 shadow-xs">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <span className="font-semibold">Gate Pass Rejected</span> by {p.approvedBy || 'Approver'}.
              <p className="mt-0.5 text-amber-800">Remarks: “{p.decisionRemarks || 'No remarks provided'}”. You may amend and resubmit.</p>
            </div>
          </div>
        )}

        {isOverdue && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 shadow-xs">
            <Clock className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <span className="font-semibold">Overdue Returnable Gate Pass</span>
              <p className="mt-0.5 text-amber-800">
                Expected return date was <strong>{fmtDate(p.expectedReturnDate)}</strong>. Items have not yet been marked returned at the gate.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3 print:block print:w-full">
        {/* Main Pass Document Section */}
        <div className="space-y-6 lg:col-span-2 min-w-0 print:w-full print:max-w-full print:m-0 print:p-0">
          {/* Printable Document Sheet Card */}
          <div className="print-document rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden print:border print:shadow-none">
            {/* Document Header with Company Branding & Clean QR Badge */}
            <div className="border-b border-slate-200 bg-linear-to-r from-slate-900 via-slate-800 to-indigo-950 px-5 py-5 text-white sm:px-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-[11px] font-bold tracking-widest text-indigo-200 uppercase">
                      MARS International India Pvt. Ltd.
                    </span>
                  </div>
                  <h1 className="mt-1 text-2xl font-black tracking-tight text-white uppercase sm:text-3xl">
                    {p.typeLabel}
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Official Movement Document & Audit Record · Gate Pass Management System
                  </p>
                </div>

                {/* Header Right: Pass Reference Card */}
                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 bg-white/5 sm:bg-transparent p-3 sm:p-0 rounded-xl border border-white/10 sm:border-none">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-indigo-300 sm:text-right font-medium">Pass Number</div>
                    <span className="inline-block mt-0.5 rounded-lg bg-white/10 px-3 py-1 font-mono text-sm font-bold tracking-wide text-white border border-white/15">
                      {p.passNo}
                    </span>
                  </div>
                  <span className="text-xs text-indigo-200/90 sm:text-right">
                    Dated: <strong>{fmtDate(p.createdAt)}</strong>
                  </span>
                </div>
              </div>

              {/* Status and Direction Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
                <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                  p.deletedAt ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                  p.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                  p.status === 'Rejected' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                  'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${p.status === 'Approved' ? 'bg-emerald-400' : p.status === 'Pending' ? 'bg-amber-400' : 'bg-rose-400'}`}></span>
                  {p.deletedAt ? 'VOID / DELETED' : p.status}
                </span>

                <span className="inline-flex items-center rounded-md bg-blue-500/20 px-2.5 py-0.5 font-semibold text-blue-200 border border-blue-500/30 uppercase tracking-wide">
                  {p.direction}
                </span>

                {p.isDirectEntry && (
                  <span className="inline-flex items-center rounded-md bg-purple-500/20 px-2.5 py-0.5 font-semibold text-purple-200 border border-purple-500/30">
                    Direct Entry
                  </span>
                )}

                <span className="inline-flex items-center rounded-md bg-slate-700/50 px-2.5 py-0.5 font-medium text-slate-300 border border-white/5">
                  Gate: {GATE_STATUS_LABELS[p.gateStatus] || p.gateStatus}
                </span>
              </div>
            </div>

            {/* Document Body: Parties, Movement & Dedicated QR Pass Tile */}
            <div className="p-4 sm:p-7 space-y-6">
              
              {/* Dedicated Gate Security QR Verification Bar for Approved Passes */}
              {p.status === 'Approved' && !p.deletedAt && p.type !== 'STORE' && (
                <div className="rounded-xl border border-indigo-100 bg-linear-to-r from-indigo-50/70 via-slate-50 to-indigo-50/50 p-3 sm:p-4 print:p-2.5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs print:shadow-none">
                  <div className="flex items-center gap-4 text-center sm:text-left">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                      <QrCode className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center justify-center sm:justify-start gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                          Gate Security Scan Code
                        </span>
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Valid for Gate Transit
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 max-w-md">
                        Scan with the GPMS Security camera scanner at Gate Entry/Exit to verify identity, driver details, and authorize physical movement.
                      </p>
                    </div>
                  </div>

                  {/* Clean Framed QR Code */}
                  <div className="flex shrink-0 flex-col items-center justify-center rounded-xl bg-white p-2 sm:p-3 print:p-1.5 border border-indigo-200/80 shadow-xs print:shadow-none">
                    <QRCodeSVG value={`GPMS:${p.passNo}`} size={84} level="M" />
                    <span className="mt-1.5 font-mono text-[10px] font-bold text-indigo-950 tracking-wider">
                      {p.passNo}
                    </span>
                  </div>
                </div>
              )}

              {/* Primary Section: 2 Column Box (Party & Transit Logistics) */}
              <div className="grid gap-4 sm:gap-6 md:grid-cols-2 print:gap-3">
                {/* Left: Consignor / Consignee / Party Details */}
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 sm:p-4 print:p-3 print:bg-white">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <Building2 className="h-4 w-4 text-brand-600" />
                    <span>Party & Organizational Info</span>
                  </div>
                  <dl className="mt-3.5 space-y-2.5 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">M/S. (Party / Vendor / Contractor)</dt>
                      <dd className="font-semibold text-slate-900 text-base">{p.partyName || '—'}</dd>
                    </div>
                    {p.vendor?.gstin && (
                      <div className="flex items-center justify-between">
                        <dt className="text-xs text-slate-500">Party GSTIN</dt>
                        <dd className="font-mono text-xs font-semibold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {p.vendor.gstin}
                        </dd>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
                      <div>
                        <dt className="text-xs text-slate-500">Department</dt>
                        <dd className="font-medium text-slate-800">{p.department || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Requester</dt>
                        <dd className="font-medium text-slate-800 truncate">{p.requester?.name || '—'}</dd>
                      </div>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Purpose of Movement</dt>
                      <dd className="font-medium text-slate-800">{p.purpose || '—'}</dd>
                    </div>
                    {p.type === 'RGP' && (
                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-indigo-50/60 border border-indigo-100 p-2.5 text-xs">
                        <div>
                          <dt className="text-indigo-900/70 font-medium">Expected Return</dt>
                          <dd className="font-bold text-indigo-950 mt-0.5">{fmtDate(p.expectedReturnDate) || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-indigo-900/70 font-medium">Return Status</dt>
                          <dd className="font-bold mt-0.5">
                            {p.returnedAt ? (
                              <span className="text-emerald-700">Returned {fmtDate(p.returnedAt)}</span>
                            ) : isOverdue ? (
                              <span className="text-rose-600">Past Due</span>
                            ) : (
                              <span className="text-slate-600">Pending Return</span>
                            )}
                          </dd>
                        </div>
                      </div>
                    )}
                    {p.type === 'INWARD' && p.poNumber && (
                      <div className="flex items-center justify-between pt-1">
                        <dt className="text-xs text-slate-500">PO / Reference No.</dt>
                        <dd className="font-mono text-xs font-semibold text-slate-800">{p.poNumber}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Right: Logistics, Vehicle & Transit */}
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 sm:p-4 print:p-3 print:bg-white flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                      <div className="flex items-center gap-2">
                        <Truck className="h-4 w-4 text-brand-600" />
                        <span>Logistics & Vehicle Details</span>
                      </div>
                      <span className="text-[10px] font-medium text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {p.direction} Transit
                      </span>
                    </div>

                    <div className="mt-3.5 space-y-2 text-sm">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <dt className="text-xs text-slate-500">Vehicle No.</dt>
                          <dd className="font-mono font-bold text-slate-900 tracking-wide text-sm truncate">
                            {p.vehicleNo || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Driver / Carrier</dt>
                          <dd className="font-medium text-slate-800 truncate">{p.driverName || '—'}</dd>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
                        <div>
                          <dt className="text-xs text-slate-500">{p.type === 'SCRAP' ? 'DC / Inv No.' : 'Invoice No.'}</dt>
                          <dd className="font-medium text-slate-800 font-mono text-xs truncate">{p.invoiceNo || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">LR / RR No.</dt>
                          <dd className="font-medium text-slate-800 text-xs truncate">{p.lrRrNo || '—'}</dd>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 text-xs">
                        <div>
                          <dt className="text-slate-500">Despatched Thru</dt>
                          <dd className="font-medium text-slate-800 truncate">{p.despatchedThrough || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Seal No.</dt>
                          <dd className="font-medium text-slate-800 truncate">{p.sealNo || '—'}</dd>
                        </div>
                      </div>

                      {(p.freightAmount != null || p.noOfPackages != null) && (
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 text-xs">
                          <div>
                            <dt className="text-slate-500">Packages</dt>
                            <dd className="font-medium text-slate-800">{p.noOfPackages ?? '—'}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Freight Terms</dt>
                            <dd className="font-medium text-slate-800 truncate">
                              {p.freightTerms ? `${p.freightTerms} · ${inr(p.freightAmount)}` : '—'}
                            </dd>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {p.weighments && p.weighments.length > 0 && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                      <span className="font-semibold text-slate-700">Weighbridge Data:</span>{' '}
                      <span className="text-slate-600">
                        {p.weighments.map((w) => `Slip #${w.slipNo}: Net ${w.net} kg (${w.status})`).join(' | ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Material Details Schedule */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-100/80 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                    <Package className="h-4 w-4 text-brand-600" />
                    <span>Material Particulars & Value</span>
                  </div>
                  <span className="text-xs text-slate-500 font-medium">
                    {p.items?.length || 0} Line Item{(p.items?.length || 0) === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Mobile View: Clean Card Blocks (< sm screens, hidden on print) */}
                <div className="divide-y divide-slate-100 sm:hidden print:hidden">
                  {p.items && p.items.length > 0 ? (
                    p.items.map((it, idx) => (
                      <div key={it.id || idx} className="p-3.5 bg-white space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-slate-900 text-xs leading-snug">
                            <span className="inline-block font-mono text-[11px] text-slate-400 mr-1.5">
                              #{it.lineNo || idx + 1}
                            </span>
                            {it.description}
                          </div>
                          <div className="font-bold text-slate-900 text-xs shrink-0 font-mono">
                            {inr(it.approxValue)}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-50">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                              {it.quantity} {it.uom}
                            </span>
                            {it.quantity && it.approxValue && (
                              <span className="text-[10px] text-slate-400">
                                (@ {inr(it.approxValue / it.quantity)})
                              </span>
                            )}
                          </div>
                          {it.remarks && (
                            <span className="text-[10px] text-slate-400 max-w-[140px] truncate" title={it.remarks}>
                              {it.remarks}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-400">No item details specified.</div>
                  )}
                  <div className="p-3 bg-slate-50 flex items-center justify-between text-xs font-bold border-t border-slate-200">
                    <span className="text-slate-600 uppercase tracking-wider text-[11px]">Total Declared Value</span>
                    <span className="text-sm font-bold text-brand-700">{inr(p.totalValue)}</span>
                  </div>
                </div>

                {/* Desktop & Print View: Full Schedule Table */}
                <div className="hidden sm:block print:block overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap min-w-max">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="px-4 py-2.5 w-12 text-center">#</th>
                        <th className="px-4 py-2.5">Item Description</th>
                        <th className="px-4 py-2.5 w-24">UoM</th>
                        <th className="px-4 py-2.5 text-right w-24">Qty</th>
                        <th className="px-4 py-2.5 text-right w-32">Rate (₹)</th>
                        <th className="px-4 py-2.5 text-right w-36">Total Value (₹)</th>
                        <th className="px-4 py-2.5">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {p.items && p.items.length > 0 ? (
                        p.items.map((it, idx) => (
                          <tr key={it.id || idx} className="hover:bg-slate-50/50">
                            <td className="px-4 py-3 text-center text-xs font-mono text-slate-400">
                              {it.lineNo || idx + 1}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {it.description}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {it.uom}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">
                              {it.quantity}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                              {it.quantity && it.approxValue ? inr(it.approxValue / it.quantity) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-900">
                              {inr(it.approxValue)}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">
                              {it.remarks || '—'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                            No item details specified.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50/90 font-semibold text-slate-900">
                        <td colSpan={5} className="px-4 py-3 text-right text-xs uppercase tracking-wider text-slate-600">
                          Total Declared Value
                        </td>
                        <td className="px-4 py-3 text-right text-base font-bold text-brand-700">
                          {inr(p.totalValue)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {p.type === 'RGP' && p.rgpSummary && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
                      <Package className="h-4 w-4 text-brand-600" />
                      <span>RGP Return Quantity Verification</span>
                    </div>
                    <Badge tone={p.rgpSummary.isClosed ? 'Approved' : 'Pending'}>
                      {p.rgpSummary.isClosed ? 'Closed (Returned)' : p.gateStatus === 'Exited' ? 'Open — Awaiting Return' : 'Pending Exit'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                      <div className="text-slate-500">Total Outward Qty</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">{p.rgpSummary.totalOutwardQty}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                      <div className="text-slate-500">Total Returned</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">{p.rgpSummary.totalReturnedQty}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                      <div className="text-slate-500">Balance Pending</div>
                      <div className={`text-base font-bold mt-0.5 ${p.rgpSummary.balanceQty > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {p.rgpSummary.balanceQty}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                      <div className="text-slate-500">Excess Qty</div>
                      <div className="text-base font-bold text-sky-700 mt-0.5">{p.rgpSummary.excessQty}</div>
                    </div>
                  </div>
                  {p.rgpReturns && p.rgpReturns.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Trip</th>
                            <th className="px-3 py-2 text-right">Received</th>
                            <th className="px-3 py-2 text-right">Cumulative</th>
                            <th className="px-3 py-2 text-right">Balance</th>
                            <th className="px-3 py-2">Vehicle / Driver</th>
                            <th className="px-3 py-2">Variance</th>
                            <th className="px-3 py-2">Verified By</th>
                            <th className="px-3 py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {p.rgpReturns.map((r) => (
                            <tr key={r.id}>
                              <td className="px-3 py-2 font-semibold text-slate-800">Trip #{r.tripNo}</td>
                              <td className="px-3 py-2 text-right font-mono">{r.returnedQty}</td>
                              <td className="px-3 py-2 text-right font-mono">{r.cumulativeQty}</td>
                              <td className="px-3 py-2 text-right font-mono">{r.balanceQty}</td>
                              <td className="px-3 py-2 text-slate-700">
                                <div className="font-mono text-[11px] font-semibold">{r.vehicleNo || '—'}</div>
                                <div className="text-[11px] text-slate-500">{r.driverName || '—'}</div>
                              </td>
                              <td className="px-3 py-2">
                                <Badge tone={r.varianceStatus === 'LESS' ? 'Pending' : r.varianceStatus === 'MORE' ? 'info' : 'Approved'}>
                                  {r.varianceStatus}
                                </Badge>
                              </td>
                              <td className="px-3 py-2 text-slate-600">{r.recordedBy || 'Security'}</td>
                              <td className="px-3 py-2 text-slate-500">{fmtDateTime(r.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Attachments (No-Print) */}
              {p.attachments && p.attachments.length > 0 && (
                <div className="no-print rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                    <span>Attached Invoices / Supporting Documents</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.attachments.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-600 shadow-2xs transition"
                        onClick={() => api.download(`/gate-passes/${p.id}/attachments/${a.id}`, a.name).catch((e) => toast(e.message, 'error'))}
                      >
                        <FileText size={13} className="text-slate-400" />
                        <span>{a.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Captured Photo Verification */}
              {(p.photo || p.gatePhoto) && (
                <div className="rounded-xl border border-slate-200 p-4 bg-white">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Audit Verification Media
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {p.photo && (
                      <div>
                        <div className="text-xs font-medium text-slate-600 mb-1.5">Request / Material Photo</div>
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: p.photo, title: `Material Snapshot: ${p.passNo}` })}
                          className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition text-left"
                        >
                          <img src={p.photo} alt="Material Snapshot" className="h-44 w-full object-cover bg-slate-900/5" />
                          <span className="absolute bottom-2 right-2 rounded-lg bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                            Click to expand
                          </span>
                        </button>
                      </div>
                    )}
                    {p.gatePhoto && (
                      <div>
                        <div className="text-xs font-medium text-slate-600 mb-1.5">Gate Verification Snapshot</div>
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: p.gatePhoto, title: `Gate Verification Photo: ${p.passNo}` })}
                          className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition text-left"
                        >
                          <img src={p.gatePhoto} alt="Gate Verification" className="h-44 w-full object-cover bg-slate-900/5" />
                          <span className="absolute bottom-2 right-2 rounded-lg bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                            Click to expand
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Official Corporate Signatures Block (Visible on Screen & Crisp in Print) */}
              <div className="mt-8 border-t border-slate-200 pt-6">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 text-center sm:text-left">
                  Authorization & Gate Sign-Offs
                </div>
                <div className={`grid grid-cols-2 gap-3 ${p.type === 'INWARD' ? 'sm:grid-cols-3' : 'sm:grid-cols-4'}`}>
                  {/* Box 1: Prepared By */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 flex flex-col justify-between min-h-[90px]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      1. Prepared By
                    </div>
                    <div className="mt-2.5 border-t border-dashed border-slate-300 pt-1.5">
                      <div className="font-semibold text-slate-900 text-xs truncate">{p.requester?.name || '—'}</div>
                      <div className="text-[10px] text-slate-400">{fmtDate(p.createdAt)}</div>
                    </div>
                  </div>

                  {/* Box 2: Authorized Approver (hidden for Inward Gate Pass) */}
                  {p.type !== 'INWARD' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 flex flex-col justify-between min-h-[90px]">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        2. Authorized By
                      </div>
                      <div className="mt-2.5 border-t border-dashed border-slate-300 pt-1.5">
                        <div className="font-semibold text-slate-900 text-xs truncate">
                          {p.status === 'Approved' ? p.approvedBy : p.status === 'Rejected' ? 'Rejected' : 'Awaiting Approval'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.decidedAt ? fmtDate(p.decidedAt) : 'Pending'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Box 3: Security Gate */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 flex flex-col justify-between min-h-[90px]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {p.type === 'INWARD' ? '2. Security Gate' : '3. Security Gate'}
                    </div>
                    <div className="mt-2.5 border-t border-dashed border-slate-300 pt-1.5">
                      <div className="font-semibold text-slate-900 text-xs truncate">
                        {p.gateEntries && p.gateEntries.length > 0 ? (p.gateEntries[0].securityUser || 'Verified') : 'Security Gate'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.gateEntries && p.gateEntries.length > 0 ? fmtDate(p.gateEntries[0].timestamp) : 'Stamp & Date'}
                      </div>
                    </div>
                  </div>

                  {/* Box 4: Receiver / Carrier Signature */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 flex flex-col justify-between min-h-[90px]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {p.type === 'INWARD' ? '3. Receiver / Carrier' : '4. Receiver / Carrier'}
                    </div>
                    <div className="mt-2.5 border-t border-dashed border-slate-300 pt-1.5">
                      <div className="font-semibold text-slate-900 text-xs truncate">{p.driverName || 'Driver / Carrier'}</div>
                      <div className="text-[10px] text-slate-400">Signature & Ack</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 text-center text-[10px] text-slate-400">
                  This is a system-generated gate pass document under MARS International India Pvt. Ltd. GPMS.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar: Approvals & Audit Timeline */}
        <div className="no-print space-y-6 min-w-0">
          {canDecide && (
            <Card title="Your Decision">
              <Field label="Remarks" hint="Optional for approval, required for rejection">
                <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Enter approval / rejection note..." />
              </Field>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button tone="secondary" icon={X} className="text-rose-600 hover:bg-rose-50 hover:border-rose-300" disabled={busy} onClick={() => decide('Rejected')}>
                  Reject
                </Button>
                <Button tone="success" icon={Check} disabled={busy} onClick={() => decide('Approved')}>
                  Approve
                </Button>
              </div>
            </Card>
          )}

          {can('approvals') && p.status === 'Pending' && p.requester.id === user.id && user.role !== 'admin' && (
            <Card>
              <div className="flex items-start gap-2.5 text-xs text-slate-500">
                <Info className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                <span>You raised this request, so another designated approver must review and authorize it.</span>
              </div>
            </Card>
          )}

          <Card title="Approval Timeline">
            <Timeline items={p.timeline} />
            {p.status === 'Pending' && !p.deletedAt && (
              <div className="mt-3 flex items-center gap-2.5 text-xs font-medium text-amber-600 bg-amber-50 rounded-lg p-2.5 border border-amber-200">
                <Clock className="h-4 w-4 shrink-0" />
                <span>Awaiting department manager approval</span>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Delete Pass Modal */}
      <Modal
        open={delOpen}
        title={`Delete ${p.passNo}?`}
        onClose={() => setDelOpen(false)}
        footer={
          <>
            <Button tone="secondary" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button tone="danger" onClick={remove}>Delete Gate Pass</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          This is a soft delete: the record is kept for audit integrity, marked invalid for gate movement, and the action is written to the audit log.
        </p>
        <Field label="Reason for Deletion" required>
          <Textarea value={delReason} onChange={(e) => setDelReason(e.target.value)} placeholder="Mandatory audit explanation..." />
        </Field>
      </Modal>

      {/* Revise Date Modal */}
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
        <p className="mb-4 text-sm text-slate-600">
          Revising the return date will put this gate pass back into <strong className="text-slate-800">Pending</strong> status. It will require approval again before any movement can happen.
        </p>
        <Field label="New Tentative Return Date" required>
          <input
            type="date"
            value={revisedDate}
            onChange={(e) => setRevisedDate(e.target.value)}
            min={new Date().toISOString().slice(0, 10)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </Field>
        <Field label="Reason for Revision" className="mt-3">
          <Textarea
            value={reviseRemarks}
            onChange={(e) => setReviseRemarks(e.target.value)}
            placeholder="Why is the return date being changed?"
          />
        </Field>
      </Modal>

      {/* Full Photo Modal */}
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
