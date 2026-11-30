import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { 
  Plus, Search, X, ChevronLeft, ChevronRight, FileOutput, Undo2, 
  FileX, ArrowDownToLine, ArrowLeftRight, CheckCircle2, Clock, 
  AlertTriangle, XCircle, Filter, Calendar
} from 'lucide-react'
import { qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { PASS_TYPES } from '../constants.js'
import { Badge, Button, Card, ErrorState, Input, Loading, PageHeader, Table, Tabs, fmtDateTime, inr, fmtDate } from '../components/ui.jsx'
import { PassDetailModal } from '../components/PassDetailModal.jsx'

const PAGE = 25

export default function PassList() {
  const { type } = useParams()
  const { user, can } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [selectedPassId, setSelectedPassId] = useState(null)
  const meta = PASS_TYPES[type]

  // Debounce search input.
  useEffect(() => {
    const t = setTimeout(() => { setTerm(q.trim()); setPage(0) }, 300)
    return () => clearTimeout(t)
  }, [q])

  const path = `/gate-passes${qs({ type, status: tab === 'All' ? '' : tab, q: term, limit: PAGE, offset: page * PAGE })}`
  const { data, error, loading, reload } = useApi(meta ? path : null)

  if (!meta) return <Card>Unknown gate pass type.</Card>
  const seeAll = ['approver', 'security', 'store', 'admin'].includes(user.role)
  const counts = data?.counts || {}

  const IconComponent = {
    NRGP: FileOutput,
    RGP: Undo2,
    SCRAP: FileX,
    INWARD: ArrowDownToLine,
    STORE: ArrowLeftRight,
  }[type] || FileOutput

  const today = new Date().toISOString().slice(0, 10)

  return (
    <>
      <PageHeader
        crumbs={[meta.short]}
        title={`${meta.short} Register`}
        subtitle={seeAll ? 'Plant-wide gate pass requests and transit records.' : 'Gate pass requests raised by your department.'}
        actions={
          can(type) && (
            <Button icon={Plus} to={`/passes/${type}/new`}>
              New {meta.short}
            </Button>
          )
        }
      />

      {/* 4 Professional KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Total */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total {meta.short}</span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <IconComponent size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{counts.total ?? '—'}</div>
          <div className="mt-1 text-[11px] text-slate-400">All registered passes</div>
        </div>

        {/* Pending */}
        <div 
          onClick={() => setTab('Pending')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-amber-300 hover:bg-amber-50/20 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Pending</span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <Clock size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-amber-600">{counts.Pending ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-400">Awaiting approval</div>
        </div>

        {/* Approved */}
        <div 
          onClick={() => setTab('Approved')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-emerald-300 hover:bg-emerald-50/20 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Approved</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600">{counts.Approved ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-400">Clear for transit</div>
        </div>

        {/* Rejected */}
        <div 
          onClick={() => setTab('Rejected')}
          className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-rose-300 hover:bg-rose-50/20 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Rejected</span>
            <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
              <XCircle size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-rose-600">{counts.Rejected ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-400">Rejected or held</div>
        </div>
      </div>

      {/* Main Register Card */}
      <Card className="mt-6 min-w-0" pad={false}>
        <div className="border-b border-slate-100 px-4 pt-2 sm:px-5">
          <Tabs
            value={tab}
            onChange={(t) => { setTab(t); setPage(0) }}
            tabs={['All', 'Pending', 'Approved', 'Rejected'].map((s) => ({
              value: s,
              label: s,
              count: s === 'All' ? counts.total : counts[s],
            }))}
          />
        </div>

        {/* Search bar inside header */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50/50 border-b border-slate-100">
          <div className="relative w-full sm:w-80">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder={`Search ${meta.short} no., party, vehicle...`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9 pr-8 text-xs sm:text-sm py-2"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 font-medium">
            {data?.data?.length ? `Showing ${page * PAGE + 1}–${page * PAGE + data.data.length} records` : ''}
          </div>
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading && !data ? (
          <Loading />
        ) : (
          <>
            {/* Mobile Card-Based List View (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100">
              {data.data.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-slate-400">
                  No records found
                </div>
              ) : (
                data.data.map((p, idx) => {
                  const d = p.revisedReturnDate || p.expectedReturnDate
                  const isOverdue = type === 'RGP' && p.gateStatus === 'Exited' && d && d < today

                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPassId(p.id)}
                      className={`p-4 active:bg-slate-100 transition cursor-pointer flex flex-col gap-2.5 ${
                        idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                      }`}
                    >
                      {/* Top Row: Pass No + Status Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-brand-700 tracking-tight">
                            {p.passNo}
                          </span>
                          {p.isDirectEntry && (
                            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-violet-100 text-violet-800">
                              DIRECT
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Badge tone={p.status}>{p.status}</Badge>
                          {p.gateStatus && p.gateStatus !== 'Pending' && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              ({p.gateStatus})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle Row: Party / Destination */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate" title={p.partyName}>
                          {p.partyName || '—'}
                        </span>
                        {p.totalValue != null && (
                          <span className="font-bold text-slate-900 shrink-0">
                            {inr(p.totalValue)}
                          </span>
                        )}
                      </div>

                      {/* Bottom Row: Requester, Vehicle & Date */}
                      <div className="flex flex-wrap items-center justify-between gap-y-1 text-[11px] text-slate-500 pt-1 border-t border-slate-100/80">
                        <div className="flex items-center gap-2">
                          {p.vehicleNo && (
                            <span className="font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                              {p.vehicleNo}
                            </span>
                          )}
                          <span>{p.requester?.name || '—'}</span>
                        </div>
                        <span>{fmtDateTime(p.createdAt)}</span>
                      </div>

                      {/* Optional Overdue Notice for RGP */}
                      {isOverdue && (
                        <div className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded flex items-center gap-1">
                          <AlertTriangle size={11} /> Overdue {fmtDate(d)}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>

            {/* Desktop Table View (>= sm) */}
            <div className="hidden sm:block">
              <Table
                rows={data.data}
                onRowClick={(p) => setSelectedPassId(p.id)}
                columns={[
                {
                  key: 'passNo',
                  label: 'Gate Pass No.',
                  render: (p) => (
                    <div className="flex flex-col">
                      <span className="font-semibold text-brand-700">
                        {p.passNo}
                      </span>
                      {p.isDirectEntry && (
                        <span className="text-[10px] font-bold text-violet-700 mt-0.5">DIRECT ENTRY</span>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'createdAt',
                  label: 'Date / Time',
                  render: (p) => <span className="text-xs text-slate-600">{fmtDateTime(p.createdAt)}</span>,
                },
                {
                  key: 'partyName',
                  label: type === 'STORE' ? 'Movement' : 'Party',
                  render: (p) => (
                    <span className="font-medium text-slate-800 line-clamp-1" title={p.partyName}>
                      {p.partyName || '—'}
                    </span>
                  ),
                },
                ...(seeAll
                  ? [{
                      key: 'requester',
                      label: 'Requester',
                      render: (p) => (
                        <div className="flex flex-col">
                          <span className="text-xs text-slate-800 font-medium">{p.requester?.name || '—'}</span>
                          {p.department && <span className="text-[10px] text-slate-400">{p.department}</span>}
                        </div>
                      ),
                    }]
                  : []),
                ...(type !== 'STORE'
                  ? [{
                      key: 'vehicleNo',
                      label: 'Vehicle',
                      render: (p) => <span className="text-xs font-semibold text-slate-900">{p.vehicleNo || '—'}</span>,
                    }]
                  : []),
                {
                  key: 'totalValue',
                  label: 'Value',
                  render: (p) => <span className="font-semibold text-slate-900">{inr(p.totalValue)}</span>,
                  className: 'text-right',
                },
                ...(type === 'RGP'
                  ? [{
                      key: 'expectedReturnDate',
                      label: 'Expected Return',
                      render: (p) => {
                        if (p.returnedAt) return <Badge tone="Approved">Returned</Badge>
                        const d = p.revisedReturnDate || p.expectedReturnDate
                        const isOverdue = p.gateStatus === 'Exited' && d && d < today
                        return isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200">
                            <AlertTriangle size={12} /> Overdue {fmtDate(d)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-700">{fmtDate(d)}</span>
                        )
                      },
                    }]
                  : []),
                {
                  key: 'status',
                  label: 'Status',
                  render: (p) => (
                    <div className="flex items-center gap-1.5">
                      <Badge tone={p.status}>{p.status}</Badge>
                      {p.gateStatus && p.gateStatus !== 'Pending' && (
                        <span className="text-[10px] text-slate-500 hidden sm:inline">
                          ({p.gateStatus})
                        </span>
                      )}
                    </div>
                  ),
                },
              ]}
              />
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5 text-xs text-slate-500">
              <span>
                Page <strong className="text-slate-800">{page + 1}</strong>
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                  className="px-3 py-1 text-xs"
                >
                  <ChevronLeft size={14} /> Previous
                </Button>
                <Button
                  size="sm"
                  tone="secondary"
                  disabled={data.data.length < PAGE}
                  onClick={() => setPage(page + 1)}
                  className="px-3 py-1 text-xs"
                >
                  Next <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* On-screen Gate Pass Detail Modal */}
      <PassDetailModal
        passId={selectedPassId}
        open={!!selectedPassId}
        onClose={() => setSelectedPassId(null)}
        onChanged={reload}
      />
    </>
  )
}
