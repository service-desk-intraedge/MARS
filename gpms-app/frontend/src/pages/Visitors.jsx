import { useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  LogIn,
  LogOut,
  QrCode,
  User,
  HardHat,
  CheckSquare,
  Eye,
  ShieldCheck,
  AlertTriangle,
  Search,
  Filter,
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  Laptop,
  Phone,
  Building2,
  Calendar,
  ExternalLink,
  ChevronRight
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Card, ErrorState, Loading, Modal, PageHeader, Table, Tabs, fmtDateTime } from '../components/ui.jsx'
import { ImagePreviewModal } from '../components/CameraCapture.jsx'

export default function Visitors() {
  const { toast, searchQuery } = useAuth()
  const [searchParams] = useSearchParams()
  const [localSearch, setLocalSearch] = useState('')
  const q = (searchQuery || searchParams.get('q') || localSearch).trim()
  const [tab, setTab] = useState('All')
  const [qr, setQr] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)
  const [selectedVisitor, setSelectedVisitor] = useState(null)
  const list = useApi(
    `/visitors${qs({
      status: ['Pending', 'Approved', 'Rejected'].includes(tab) ? tab : '',
      inside: tab === 'Inside' ? 'true' : '',
      q: q || undefined
    })}`
  )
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

  const decide = async (v, decision) => {
    let remarks = null
    if (decision === 'Rejected') {
      remarks = window.prompt(`Enter reason for rejecting ${v.name}'s visit:`)
      if (!remarks || !remarks.trim()) return toast('Remarks are required to reject', 'error')
      remarks = remarks.trim()
    }
    try {
      await api.post(`/visitors/${v.id}/decision`, { decision, remarks })
      toast(`Visitor ${v.name} ${decision.toLowerCase()} — notification sent`)
      list.reload()
      setSelectedVisitor(null)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const visitors = list.data?.data || []
  const counts = list.data?.counts || {}

  // Stable, meaningful register-wide KPI metrics (independent of active filter tab)
  const totalCount = counts.total ?? visitors.length
  const insideCount = counts.inside ?? visitors.filter((v) => v.inTime && !v.outTime).length
  const pendingCount = counts.pending ?? visitors.filter((v) => v.status === 'Pending').length
  const approvedCount = counts.approved ?? visitors.filter((v) => v.status === 'Approved').length
  const rejectedCount = counts.rejected ?? visitors.filter((v) => v.status === 'Rejected').length
  const factoryCount = counts.factory ?? visitors.filter((v) => v.visitType === 'Factory Visit').length

  return (
    <div className="w-full max-w-full overflow-hidden space-y-6">
      <PageHeader
        crumbs={['Security', 'Visitor Register']}
        title="Visitor Register"
        subtitle="Digital Gate Access Logs and FORM-1839 Health Declarations for campus visitors & contractors."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button tone="secondary" icon={QrCode} onClick={() => setQr(true)}>
              Gate Self-Service QR
            </Button>
            <Button to="/visitor-pass" icon={User}>
              New Walk-in Visitor
            </Button>
          </div>
        }
      />

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Registered</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <Users size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900">{totalCount}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">Visitor passes logged</div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Currently Inside</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <LogIn size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-blue-900">{insideCount}</div>
          <div className="mt-0.5 text-[11px] text-blue-700/80">Active in facility</div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Awaiting Approval</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-amber-900">{pendingCount}</div>
          <div className="mt-0.5 text-[11px] text-amber-700/80">Pending host review</div>
        </div>

        <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-purple-700 uppercase tracking-wider">Factory Visits</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600 text-white shadow-xs">
              <HardHat size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-purple-900">{factoryCount}</div>
          <div className="mt-0.5 text-[11px] text-purple-700/80">PPE & shoe provisioned</div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        {/* Filter and Tab Header Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 p-4">
          <div className="overflow-x-auto no-scrollbar">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'All', label: `All Visitors (${totalCount})` },
                { value: 'Pending', label: `Pending (${pendingCount})` },
                { value: 'Approved', label: `Approved (${approvedCount})` },
                { value: 'Inside', label: `Inside (${insideCount})` },
                { value: 'Rejected', label: `Rejected (${rejectedCount})` },
              ]}
            />
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Filter visitor, pass #, phone..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs placeholder:text-slate-400 focus:border-brand-500 focus:outline-none shadow-2xs"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : (
          <>
            {/* Mobile Card-Based List View (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100">
              {visitors.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-slate-400">
                  No visitor entries found
                </div>
              ) : (
                visitors.map((v, idx) => (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVisitor(v)}
                    className={`p-4 active:bg-slate-100 transition cursor-pointer flex flex-col gap-2.5 ${
                      idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    {/* Top Row: Photo + Pass No + Status Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {v.photo ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setPreviewPhoto({ src: v.photo, title: `Visitor Photo: ${v.name} (${v.passNo})` })
                            }}
                            className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-slate-200 shadow-2xs"
                          >
                            <img src={v.photo} alt={v.name} className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 border border-slate-200">
                            <User size={18} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-bold text-brand-600 block truncate">
                            {v.passNo}
                          </span>
                          <span className="font-semibold text-slate-900 text-sm block truncate">
                            {v.name}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                            v.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : v.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              v.status === 'Approved' ? 'bg-emerald-500' : v.status === 'Rejected' ? 'bg-rose-500' : 'bg-amber-500'
                            }`}
                          />
                          {v.status}
                        </span>
                        {v.visitType === 'Factory Visit' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                            <HardHat size={11} className="text-amber-600" /> Factory
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Middle Details: Company, Host, Phone */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Company</span>
                        <span className="font-medium text-slate-800 truncate block">{v.comingFrom || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Host</span>
                        <span className="font-medium text-slate-800 truncate block">{v.hostName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Contact</span>
                        <span className="font-mono text-slate-700 text-[11px] truncate block">{v.contactNo || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Health (1839)</span>
                        {v.health?.hasFlag ? (
                          <span className="font-bold text-rose-600 text-[11px]">DECLARED</span>
                        ) : (
                          <span className="font-bold text-emerald-600 text-[11px]">CLEAR</span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Row: In/Out Timings + Action Button */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80 text-[11px] text-slate-500">
                      <div className="leading-snug truncate">
                        {v.inTime ? (
                          <span>In: {fmtDateTime(v.inTime)}</span>
                        ) : (
                          <span>Created: {fmtDateTime(v.createdAt)}</span>
                        )}
                      </div>
                      <div className="shrink-0 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {v.status === 'Pending' ? (
                          <>
                            <Button
                              size="sm"
                              tone="success"
                              icon={CheckCircle2}
                              onClick={() => decide(v, 'Approved')}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              tone="secondary"
                              icon={XCircle}
                              className="text-rose-600"
                              onClick={() => decide(v, 'Rejected')}
                            >
                              Reject
                            </Button>
                          </>
                        ) : v.status === 'Approved' && !v.inTime ? (
                          <Button
                            size="sm"
                            icon={LogIn}
                            onClick={() => move(v, 'check-in')}
                          >
                            Check in
                          </Button>
                        ) : v.inTime && !v.outTime ? (
                          <Button
                            size="sm"
                            tone="secondary"
                            icon={LogOut}
                            onClick={() => move(v, 'check-out')}
                          >
                            Check out
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            tone="ghost"
                            icon={Eye}
                            onClick={() => setSelectedVisitor(v)}
                          >
                            Details
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table View (>= sm) */}
            <div className="hidden sm:block overflow-x-auto">
              <Table
                compact
                rows={visitors}
                empty="No visitor entries found"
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
                        className="font-mono text-xs font-bold text-brand-600 hover:text-brand-800 hover:underline whitespace-nowrap text-left cursor-pointer"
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
                          className="group relative h-9 w-9 overflow-hidden rounded-xl border border-slate-200 shadow-2xs hover:ring-2 hover:ring-brand-500 transition"
                        >
                          <img src={v.photo} alt={v.name} className="h-full w-full object-cover" />
                        </button>
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-400 border border-slate-200">
                          <User size={16} />
                        </div>
                      ),
                  },
                  {
                    key: 'name',
                    label: 'Visitor',
                    render: (v) => (
                      <div className="leading-tight max-w-[150px]">
                        <span className="font-semibold text-slate-900 text-xs truncate block">{v.name}</span>
                        <span className="text-[11px] text-slate-400 font-mono">{v.contactNo}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'comingFrom',
                    label: 'Company / Host',
                    render: (v) => (
                      <div className="leading-tight max-w-[160px]">
                        <span className="font-medium text-slate-800 text-xs truncate block">{v.comingFrom}</span>
                        <span className="text-[11px] text-slate-400 truncate block">Host: {v.hostName}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'visitType',
                    label: 'Visit Type',
                    render: (v) =>
                      v.visitType === 'Factory Visit' ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200 whitespace-nowrap">
                            <HardHat size={12} className="text-amber-600" /> Factory
                          </span>
                          {v.shoeSize && (
                            <div className="text-[10px] text-amber-900 mt-0.5 font-bold">
                              Shoe: Size {v.shoeSize}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          General
                        </span>
                      ),
                  },
                  {
                    key: 'laptopDetails',
                    label: 'Laptop',
                    render: (v) => (
                      <span className="text-xs text-slate-500 truncate max-w-[100px] block font-mono">
                        {v.laptopDetails || '—'}
                      </span>
                    ),
                  },
                  {
                    key: 'health',
                    label: 'Health (1839)',
                    render: (v) =>
                      v.health?.hasFlag ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                          DECLARED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                          CLEAR
                        </span>
                      ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (v) => (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                          v.status === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : v.status === 'Rejected'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            v.status === 'Approved' ? 'bg-emerald-500' : v.status === 'Rejected' ? 'bg-rose-500' : 'bg-amber-500'
                          }`}
                        />
                        {v.status}
                      </span>
                    ),
                  },
                  {
                    key: 'timing',
                    label: 'In / Out Time',
                    render: (v) => (
                      <div className="text-[11px] text-slate-500 whitespace-nowrap leading-snug">
                        <div>In: {v.inTime ? fmtDateTime(v.inTime) : '—'}</div>
                        <div>Out: {v.outTime ? fmtDateTime(v.outTime) : '—'}</div>
                      </div>
                    ),
                  },
                  {
                    key: 'act',
                    label: 'Action',
                    render: (v) =>
                      v.status === 'Pending' ? (
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button
                            size="sm"
                            tone="success"
                            icon={CheckCircle2}
                            onClick={() => decide(v, 'Approved')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            tone="secondary"
                            icon={XCircle}
                            className="text-rose-600"
                            onClick={() => decide(v, 'Rejected')}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : v.status === 'Approved' && !v.inTime ? (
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
            </div>
          </>
        )}
      </div>

      {/* Visitor Detail Modal with Complete Health & Factory PPE Info */}
      {selectedVisitor && (
        <Modal
          open={!!selectedVisitor}
          title={`Visitor Gate Pass: ${selectedVisitor.passNo}`}
          onClose={() => setSelectedVisitor(null)}
          footer={
            <div className="flex items-center justify-between w-full">
              <div className="text-xs text-slate-400">
                Created: {fmtDateTime(selectedVisitor.createdAt)}
              </div>
              <div className="flex gap-2">
                <Button tone="secondary" onClick={() => setSelectedVisitor(null)}>
                  Close
                </Button>
                {selectedVisitor.status === 'Pending' && (
                  <>
                    <Button
                      tone="secondary"
                      icon={XCircle}
                      className="text-rose-600"
                      onClick={() => decide(selectedVisitor, 'Rejected')}
                    >
                      Reject
                    </Button>
                    <Button
                      tone="success"
                      icon={CheckCircle2}
                      onClick={() => decide(selectedVisitor, 'Approved')}
                    >
                      Approve Visitor
                    </Button>
                  </>
                )}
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
              </div>
            </div>
          }
        >
          <div className="space-y-5 text-sm">
            {/* Header Identity Row */}
            <div className="flex items-start gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              {selectedVisitor.photo ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPhoto({
                      src: selectedVisitor.photo,
                      title: `Visitor Photo: ${selectedVisitor.name} (${selectedVisitor.passNo})`,
                    })
                  }
                  className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 shadow-xs hover:ring-2 hover:ring-brand-500"
                >
                  <img src={selectedVisitor.photo} alt={selectedVisitor.name} className="h-full w-full object-cover" />
                  <span className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-[10px] text-white font-medium">
                    Expand
                  </span>
                </button>
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-400">
                  <User size={28} />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-base truncate">{selectedVisitor.name}</h3>
                  <Badge>{selectedVisitor.status}</Badge>
                </div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">{selectedVisitor.contactNo}</div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <div>Company: <strong>{selectedVisitor.comingFrom}</strong></div>
                  <div>Host: <strong>{selectedVisitor.hostName}</strong></div>
                </div>
              </div>
            </div>

            {/* Visit Details Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-400 block font-semibold uppercase tracking-wider text-[10px]">Purpose</span>
                <span className="font-medium text-slate-800 mt-1 block">{selectedVisitor.purpose || '—'}</span>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-400 block font-semibold uppercase tracking-wider text-[10px]">Equipment / Laptop</span>
                <span className="font-mono text-slate-800 mt-1 block truncate">{selectedVisitor.laptopDetails || 'None'}</span>
              </div>
            </div>

            {/* Factory Visit Requirements & PPE Gear Provisioning */}
            {selectedVisitor.visitType === 'Factory Visit' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                <div className="mb-3 flex items-center justify-between border-b border-amber-200/80 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white shadow-2xs">
                      <HardHat size={16} />
                    </div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950">
                      Factory Safety Provisioning (To be issued at Turnstile)
                    </h4>
                  </div>
                  <span className="rounded-md bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-950 border border-amber-300">
                    Shoe: Size {selectedVisitor.shoeSize || 'N/A'}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-amber-200/70 bg-white p-3">
                    <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-2">
                      PPE Equipment Requested
                    </span>
                    {selectedVisitor.ppeRequirements && Object.keys(selectedVisitor.ppeRequirements).length > 0 ? (
                      <div className="space-y-1 text-xs">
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
                            <div key={key} className="flex items-center justify-between py-0.5 border-b border-slate-50 last:border-0">
                              <span className="text-slate-600">{labels[key] || key}</span>
                              {isReq ? (
                                <span className="font-semibold text-emerald-700 flex items-center gap-1 text-[11px]">
                                  <ShieldCheck size={12} className="text-emerald-600" /> Issue
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[10px]">No</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic">Standard plant PPE gear required.</div>
                    )}
                  </div>

                  <div className="rounded-lg border border-amber-200/70 bg-white p-3">
                    <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-2">
                      Safety Checklist Acknowledgment
                    </span>
                    {selectedVisitor.safetyChecklist && Object.keys(selectedVisitor.safetyChecklist).length > 0 ? (
                      <div className="space-y-1.5 text-xs">
                        {Object.entries(selectedVisitor.safetyChecklist).map(([key, acknowledged]) => {
                          const checklistLabels = {
                            escortRequired: 'Host escort at all times in plant',
                            noLooseJewelry: 'No loose jewelry, watches or rings',
                            noPhotography: 'No unauthorized photography',
                            designatedWalkways: 'Follow designated walkways',
                            emergencyEvac: 'Follow host in evacuation',
                          }
                          return (
                            <div key={key} className="flex items-center gap-1.5">
                              {acknowledged ? (
                                <CheckSquare size={13} className="text-emerald-600 shrink-0" />
                              ) : (
                                <AlertTriangle size={13} className="text-amber-500 shrink-0" />
                              )}
                              <span className={acknowledged ? 'text-slate-700 font-medium' : 'text-slate-400'}>
                                {checklistLabels[key] || key}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-700 flex items-center gap-1 font-medium">
                        <CheckSquare size={13} /> Full GMP & Safety Declaration accepted.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600">
                <strong>General Visit:</strong> Standard visitor badge issued. Visitor does not require production line safety shoes or specialized factory PPE.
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

      {/* Gate Self-Service QR Modal */}
      <Modal open={qr} title="Visitor Self-Registration QR Code" onClose={() => setQr(false)}>
        <div className="text-center p-2">
          <div className="inline-block p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
            <QRCodeSVG value={link} size={180} />
          </div>
          <p className="mt-4 text-xs font-medium text-slate-700">
            Print and mount this QR code at Security Gate Turnstiles. Visitors scan with their smartphones to submit personal details, take a photo, and execute the FORM-1839 health declaration.
          </p>
          <div className="mt-3 p-2 bg-slate-50 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-600 break-all">
            {link}
          </div>
          <div className="mt-4 flex justify-center gap-2">
            <Button tone="secondary" onClick={() => setQr(false)}>
              Close
            </Button>
            <Button icon={ExternalLink} onClick={() => window.open(link, '_blank')}>
              Open Form Link
            </Button>
          </div>
        </div>
      </Modal>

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
