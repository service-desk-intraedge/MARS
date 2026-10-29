import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { LogIn, LogOut, QrCode, User, HardHat, CheckSquare, Eye, ShieldCheck, AlertTriangle } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Card, ErrorState, Loading, Modal, PageHeader, Table, Tabs, fmtDateTime } from '../components/ui.jsx'
import { ImagePreviewModal } from '../components/CameraCapture.jsx'

export default function Visitors() {
  const { toast, searchQuery } = useAuth()
  const [searchParams] = useSearchParams()
  const q = searchQuery || searchParams.get('q') || ''
  const [tab, setTab] = useState('All')
  const [qr, setQr] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const [selectedVisitor, setSelectedVisitor] = useState(null)
  const list = useApi(`/visitors${qs({ status: ['Pending', 'Approved', 'Rejected'].includes(tab) ? tab : '', inside: tab === 'Inside' ? 'true' : '', q: q.trim() || undefined })}`)
  const link = `${location.origin}${location.pathname}#/visitor-pass`

  const move = async (v, action) => {
    try {
      await api.post(`/visitors/${v.id}/${action}`)
      toast(`${v.name} ${action === 'check-in' ? 'checked in' : 'checked out'}`)
      list.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <PageHeader
        crumbs={['Security', 'Visitor Register']}
        title="Visitor Register"
        subtitle="Digital Visitor Entry Register and FORM-1839 health declarations."
        actions={<><Button tone="secondary" icon={QrCode} onClick={() => setQr(true)}>Gate QR for visitors</Button><Button to="/visitor-pass">New walk-in visitor</Button></>}
      />
      <Card pad={false}>
        <div className="px-5 pt-1">
          <Tabs value={tab} onChange={setTab} tabs={['All', 'Pending', 'Approved', 'Inside', 'Rejected'].map((t) => ({ value: t, label: t }))} />
        </div>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : (
          <Table
            compact
            rows={list.data.data}
            onRowClick={(v) => setSelectedVisitor(v)}
            columns={[
              {
                key: 'passNo',
                label: 'Pass No.',
                render: (v) => (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedVisitor(v)
                    }}
                    className="font-semibold text-brand-600 hover:text-brand-800 hover:underline whitespace-nowrap text-left cursor-pointer"
                  >
                    {v.passNo}
                  </button>
                ),
              },
              {
                key: 'photo',
                label: 'Photo',
                render: (v) =>
                  v.photo ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setPreviewPhoto({ src: v.photo, title: `Visitor Photo: ${v.name} (${v.passNo})` })
                      }}
                      className="group relative h-9 w-9 overflow-hidden rounded-full border border-slate-200 shadow-xs hover:ring-2 hover:ring-brand-500"
                    >
                      <img src={v.photo} alt={v.name} className="h-full w-full object-cover" />
                    </button>
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <User size={16} />
                    </div>
                  ),
              },
              {
                key: 'name',
                label: 'Name',
                render: (v) => (
                  <div className="leading-tight">
                    <span className="font-medium text-slate-900">{v.name}</span>
                    <div className="text-[11px] text-slate-400">{v.contactNo}</div>
                  </div>
                ),
              },
              { key: 'comingFrom', label: 'Company', render: (v) => <span className="text-xs text-slate-700">{v.comingFrom}</span> },
              { key: 'hostName', label: 'Host', render: (v) => <span className="text-xs text-slate-700">{v.hostName}</span> },
              {
                key: 'visitType',
                label: 'Visit Type',
                render: (v) =>
                  v.visitType === 'Factory Visit' ? (
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300 ring-inset">
                        <HardHat size={12} /> Factory
                      </span>
                      {v.shoeSize && (
                        <div className="text-[10px] text-amber-900 mt-0.5 font-bold">
                          Shoe: Size {v.shoeSize}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-600">General</span>
                  ),
              },
              { key: 'laptopDetails', label: 'Laptop', render: (v) => <span className="text-xs text-slate-500">{v.laptopDetails || '—'}</span> },
              { key: 'health', label: 'Health', render: (v) => (v.health.hasFlag ? <Badge tone="Rejected">Declared</Badge> : <Badge tone="Approved">Clear</Badge>) },
              { key: 'status', label: 'Status', render: (v) => <Badge>{v.status}</Badge> },
              { key: 'inTime', label: 'In', render: (v) => <span className="text-xs text-slate-500 whitespace-nowrap">{fmtDateTime(v.inTime)}</span> },
              { key: 'outTime', label: 'Out', render: (v) => <span className="text-xs text-slate-500 whitespace-nowrap">{fmtDateTime(v.outTime)}</span> },
              {
                key: 'act',
                label: '',
                render: (v) =>
                  v.status === 'Approved' && !v.inTime ? (
                    <Button
                      size="sm"
                      icon={LogIn}
                      onClick={(e) => {
                        e.stopPropagation()
                        move(v, 'check-in')
                      }}
                    >
                      Check in
                    </Button>
                  ) : v.inTime && !v.outTime ? (
                    <Button
                      size="sm"
                      tone="secondary"
                      icon={LogOut}
                      onClick={(e) => {
                        e.stopPropagation()
                        move(v, 'check-out')
                      }}
                    >
                      Check out
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      tone="ghost"
                      icon={Eye}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedVisitor(v)
                      }}
                    >
                      Details
                    </Button>
                  ),
              },
            ]}
          />
        )}
      </Card>

      {/* Visitor Detail Modal */}
      {selectedVisitor && (
        <Modal
          open={!!selectedVisitor}
          title={`Visitor Pass: ${selectedVisitor.passNo}`}
          onClose={() => setSelectedVisitor(null)}
          wide
          footer={
            <div className="flex items-center justify-between w-full">
              <div className="text-xs text-slate-400">
                Created: {fmtDateTime(selectedVisitor.createdAt)}
              </div>
              <div className="flex gap-2">
                {selectedVisitor.status === 'Approved' && !selectedVisitor.inTime && (
                  <Button
                    icon={LogIn}
                    onClick={() => {
                      move(selectedVisitor, 'check-in')
                      setSelectedVisitor(null)
                    }}
                  >
                    Check In Visitor
                  </Button>
                )}
                {selectedVisitor.inTime && !selectedVisitor.outTime && (
                  <Button
                    tone="secondary"
                    icon={LogOut}
                    onClick={() => {
                      move(selectedVisitor, 'check-out')
                      setSelectedVisitor(null)
                    }}
                  >
                    Check Out Visitor
                  </Button>
                )}
                <Button tone="secondary" onClick={() => setSelectedVisitor(null)}>
                  Close
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-5">
            {/* Header overview banner */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-3.5">
                {selectedVisitor.photo ? (
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto({ src: selectedVisitor.photo, title: `Visitor Photo: ${selectedVisitor.name} (${selectedVisitor.passNo})` })}
                    className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-300 shadow-xs hover:ring-2 hover:ring-brand-500"
                  >
                    <img src={selectedVisitor.photo} alt={selectedVisitor.name} className="h-full w-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 py-0.5 text-[9px] text-center text-white">Zoom</span>
                  </button>
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-400">
                    <User size={28} />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{selectedVisitor.name}</h3>
                  <div className="text-xs text-slate-500">Contact: <span className="font-mono font-medium text-slate-700">{selectedVisitor.contactNo}</span></div>
                  <div className="text-xs text-slate-500">From: <span className="font-medium text-slate-700">{selectedVisitor.comingFrom}</span></div>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                <Badge>{selectedVisitor.status}</Badge>
                {selectedVisitor.visitType === 'Factory Visit' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
                    <HardHat size={14} /> Factory Visit
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    General Visit
                  </span>
                )}
              </div>
            </div>

            {/* Visit particulars grid */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Visit Details</div>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Whom to Meet (Host):</dt>
                    <dd className="font-semibold text-slate-800">{selectedVisitor.hostName}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Purpose / Notes:</dt>
                    <dd className="font-medium text-slate-800 max-w-[200px] text-right truncate" title={selectedVisitor.purpose}>
                      {selectedVisitor.purpose || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Laptop Registered:</dt>
                    <dd className="font-medium text-slate-800">{selectedVisitor.laptopDetails || 'None'}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Movement & Audit</div>
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">In Time:</dt>
                    <dd className="font-medium text-slate-800">{fmtDateTime(selectedVisitor.inTime) || 'Not yet checked in'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Out Time:</dt>
                    <dd className="font-medium text-slate-800">{fmtDateTime(selectedVisitor.outTime) || '—'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Host Decision:</dt>
                    <dd className="font-medium text-slate-800">
                      {selectedVisitor.decidedBy ? `${selectedVisitor.decidedBy} (${fmtDateTime(selectedVisitor.decidedAt)})` : 'Pending decision'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* FACTORY VISIT GEAR & CHECKLIST DISPENSING SECTION */}
            {selectedVisitor.visitType === 'Factory Visit' ? (
              <div className="rounded-xl border-2 border-amber-300 bg-amber-50/40 p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between border-b border-amber-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white shadow-2xs">
                      <HardHat size={16} />
                    </div>
                    <h4 className="text-sm font-bold text-amber-950">
                      Factory Safety Provisioning (To be issued at Turnstile)
                    </h4>
                  </div>
                  <span className="rounded-md bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950 ring-1 ring-amber-400/50">
                    Required Shoe Size: UK/India {selectedVisitor.shoeSize || 'Not specified'}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Safety Shoes and PPE Checklist */}
                  <div className="rounded-lg border border-amber-200/70 bg-white p-3">
                    <span className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                      PPE Equipment Requested
                    </span>
                    {selectedVisitor.ppeRequirements && Object.keys(selectedVisitor.ppeRequirements).length > 0 ? (
                      <div className="space-y-1.5">
                        {Object.entries(selectedVisitor.ppeRequirements).map(([key, isReq]) => {
                          const labels = {
                            safetyShoes: `Safety Shoes (Size ${selectedVisitor.shoeSize || '—'})`,
                            safetyHelmet: 'Safety Helmet',
                            safetyGoggles: 'Safety Goggles / Glasses',
                            highVisVest: 'High-Visibility Safety Vest',
                            earPlugs: 'Ear Protection / Ear Plugs',
                            hairNet: 'Hair Net / Beard Cover (GMP)',
                          }
                          return (
                            <div key={key} className="flex items-center justify-between text-xs py-0.5 border-b border-slate-50">
                              <span className="text-slate-600">{labels[key] || key}</span>
                              {isReq ? (
                                <span className="font-semibold text-emerald-700 flex items-center gap-1">
                                  <ShieldCheck size={13} className="text-emerald-600" /> Dispense
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[11px]">Not needed</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic">Standard plant PPE gear required.</div>
                    )}
                  </div>

                  {/* Safety rules acknowledgment check */}
                  <div className="rounded-lg border border-amber-200/70 bg-white p-3">
                    <span className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                      Visitor Safety Checklist Acknowledgment
                    </span>
                    {selectedVisitor.safetyChecklist && Object.keys(selectedVisitor.safetyChecklist).length > 0 ? (
                      <div className="space-y-1.5">
                        {Object.entries(selectedVisitor.safetyChecklist).map(([key, acknowledged]) => {
                          const checklistLabels = {
                            escortRequired: 'Host escort at all times in production areas',
                            noLooseJewelry: 'No loose jewelry, watches or rings',
                            noPhotography: 'No unauthorized photography / recording',
                            designatedWalkways: 'Follow designated pedestrian walkways',
                            emergencyEvac: 'Follow host in case of emergency evacuation',
                          }
                          return (
                            <div key={key} className="flex items-center gap-2 text-xs py-0.5">
                              {acknowledged ? (
                                <CheckSquare size={14} className="text-emerald-600 shrink-0" />
                              ) : (
                                <AlertTriangle size={14} className="text-amber-500 shrink-0" />
                              )}
                              <span className={acknowledged ? 'text-slate-700 font-medium' : 'text-slate-400'}>
                                {checklistLabels[key] || key}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
                        <CheckSquare size={14} /> Full GMP & Safety Declaration acknowledged upon application.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 flex items-center gap-2">
                <span>ℹ️</span>
                <span><strong>General Visit:</strong> Standard visitor badge issued. Visitor does not require production line safety shoes or specialized factory PPE.</span>
              </div>
            )}

            {/* Health Declaration Summary */}
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Health Declaration (FORM-1839)
                </span>
                {selectedVisitor.health?.hasFlag ? (
                  <Badge tone="Rejected">Condition Declared</Badge>
                ) : (
                  <Badge tone="Approved">Clear</Badge>
                )}
              </div>
              {selectedVisitor.health?.hasFlag ? (
                <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800 border border-rose-200">
                  <strong>Declared Condition:</strong> {selectedVisitor.health.details || 'Symptoms declared — per GMP rules, do not allow entry into open food production areas.'}
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Visitor declared no infectious skin, eye, respiratory diseases, allergies, or typhoid history.
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
      <Modal open={qr} title="Visitor self-registration QR" onClose={() => setQr(false)}>
        <div className="text-center">
          <QRCodeSVG value={link} size={200} className="mx-auto" />
          <p className="mt-4 text-sm text-slate-600">Print and place this at the visitor gate. Visitors scan it to fill the entry form and health declaration on their phone.</p>
          <p className="mt-2 text-xs break-all text-slate-400">{link}</p>
          <Link to="/visitor-pass" className="mt-2 inline-block text-sm text-brand-600 hover:underline">Open visitor form</Link>
        </div>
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
