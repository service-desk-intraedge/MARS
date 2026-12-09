import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  AlarmClock, ArrowDownToLine, ArrowLeftRight, CheckSquare, DoorOpen, 
  FileOutput, FileX, Plus, QrCode, Scale, Truck, Undo2, Users, 
  ShieldCheck, BarChart3, FileBarChart, Clock, CheckCircle2, ChevronRight,
  TrendingUp, Activity, AlertCircle, ArrowUpRight
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { ROLE_LABELS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Loading, PageHeader, inr, fmtDate } from '../components/ui.jsx'
import { PassDetailModal } from '../components/PassDetailModal.jsx'

const PASS_ACTIONS = [
  { type: 'NRGP', label: 'Non-Returnable Pass', short: 'NRGP', icon: FileOutput, tone: 'text-brand-600 bg-brand-50' },
  { type: 'RGP', label: 'Returnable Pass', short: 'RGP', icon: Undo2, tone: 'text-indigo-600 bg-indigo-50' },
  { type: 'SCRAP', label: 'Scrap Outward', short: 'Scrap', icon: FileX, tone: 'text-purple-600 bg-purple-50' },
  { type: 'INWARD', label: 'Inward Material', short: 'Inward', icon: ArrowDownToLine, tone: 'text-emerald-600 bg-emerald-50' },
  { type: 'STORE', label: 'Store Movement', short: 'Store', icon: ArrowLeftRight, tone: 'text-blue-600 bg-blue-50' },
]

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function RecentPassList({ rows = [], empty = 'No recent gate passes', onSelect }) {
  if (!rows.length) {
    return <div className="p-8 text-center text-xs sm:text-sm text-slate-400">{empty}</div>
  }

  return (
    <div className="divide-y divide-slate-100">
      {rows.map((p) => (
        <div
          key={p.id}
          onClick={() => onSelect(p.id)}
          className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 px-4 py-3 sm:px-5 sm:py-3.5 hover:bg-slate-50/80 cursor-pointer transition-colors"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-brand-700 group-hover:text-brand-800 text-xs sm:text-sm">
                {p.passNo}
              </span>
              {p.isDirectEntry && <Badge tone="Direct">Direct</Badge>}
              <span className="hidden sm:inline-block text-slate-300">·</span>
              <span className="text-xs font-medium text-slate-700 hidden sm:inline-block truncate max-w-[140px]">
                {p.typeLabel || p.type}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11px] sm:text-xs text-slate-500">
              {[p.partyName || p.vendor?.name, p.firstItem || (p.items && p.items[0]?.description), fmtDate(p.createdAt)].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <span className="text-xs font-semibold text-slate-900 sm:text-right">
              {p.totalValue ? inr(p.totalValue) : '—'}
            </span>
            <Badge tone={p.status}>{p.status}</Badge>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { user, can, activeGate } = useAuth()
  const navigate = useNavigate()
  const [selectedPassId, setSelectedPassId] = useState(null)
  const [typeFilter, setTypeFilter] = useState('ALL')

  const dash = useApi('/dashboard')
  const recent = useApi(typeFilter === 'ALL' ? '/gate-passes?limit=10' : `/gate-passes?type=${typeFilter}&limit=10`)

  if (dash.error) return <ErrorState error={dash.error} onRetry={dash.reload} />
  if (!dash.data) return <Loading />

  const first = user?.name ? user.name.split(' ')[0] : 'User'
  const roleCode = user?.role || 'requester'
  const isPersonal = dash.data.kind === 'personal'

  // Dynamic role-specific subtitle description
  const roleSubtitle = {
    admin: 'Plant-wide gate activity, approvals pipeline, and operational security overview.',
    approver: 'Requests awaiting your review, active transit passes, and SLA tracking.',
    security: `Active security checkpoint overview for ${activeGate || 'Gate Security'}.`,
    store: 'Inventory movements, direct entries, and weighbridge transit records.',
    vendor: 'Status of your inward dispatches and gate clearance progress.',
    requester: "Track status of your raised passes and dispatch movements.",
  }[roleCode] || 'Plant-wide gate activity overview.'

  // Dynamic role-specific primary actions
  const primaryQuickActions = [
    (can('approvals') || user?.role !== 'vendor') && {
      title: 'Pending Approvals',
      desc: 'Review passes & visitor requests',
      count: dash.data.stats?.pendingApprovals,
      icon: CheckSquare,
      to: '/approvals',
      tone: 'text-amber-700 bg-amber-50 hover:border-amber-300',
    },
    can('gate') && {
      title: 'Scan & Verify Pass',
      desc: 'Barcode/QR gate check-in',
      icon: QrCode,
      to: '/gate',
      tone: 'text-brand-700 bg-brand-50 hover:border-brand-300',
    },
    can('direct') && {
      title: 'Direct Gate Pass',
      desc: 'Store emergency issuance',
      icon: DoorOpen,
      to: '/direct',
      tone: 'text-violet-700 bg-violet-50 hover:border-violet-300',
    },
    can('weighbridge') && {
      title: 'Weighbridge Entry',
      desc: 'Gross/Tare weight recording',
      icon: Scale,
      to: '/weighbridge',
      tone: 'text-blue-700 bg-blue-50 hover:border-blue-300',
    },
    can('visitors') && {
      title: 'Visitor Register',
      desc: 'Guest check-in & badges',
      count: dash.data.stats?.visitorsInside,
      countLabel: 'inside',
      icon: Users,
      to: '/visitors',
      tone: 'text-teal-700 bg-teal-50 hover:border-teal-300',
    },
    can('analytics') && {
      title: 'Analytics & Insights',
      desc: 'Plant performance KPIs',
      icon: BarChart3,
      to: '/analytics',
      tone: 'text-indigo-700 bg-indigo-50 hover:border-indigo-300',
    },
  ].filter(Boolean)

  // Personal View (End Users, Vendors, standard Requesters)
  if (isPersonal) {
    const c = dash.data.counts || {}
    const byType = dash.data.byType || {}
    const authorizedNewPasses = PASS_ACTIONS.filter((q) => can(q.type))
    const activeCounts = typeFilter === 'ALL' ? c : (byType[typeFilter] || { total: 0, Pending: 0, Approved: 0, Rejected: 0 })

    const renderPartition = (statusKey, fallbackText) => {
      const entries = authorizedNewPasses
        .map(({ type, short }) => ({
          type,
          short,
          n: byType[type]?.[statusKey] || 0,
        }))
        .filter((x) => x.n > 0)

      if (!entries.length) {
        return <div className="mt-1.5 text-[11px] text-slate-400">{fallbackText}</div>
      }

      return (
        <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
          {entries.map((e) => (
            <button
              key={e.type}
              type="button"
              onClick={() => setTypeFilter(typeFilter === e.type ? 'ALL' : e.type)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                typeFilter === e.type
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              title={`Filter by ${e.short}`}
            >
              <span>{e.short}:</span>
              <span className="font-bold">{e.n}</span>
            </button>
          ))}
        </div>
      )
    }

    return (
      <>
        <PageHeader
          crumbs={['Dashboard']}
          title={`${greeting()}, ${first} 👋`}
          subtitle={roleSubtitle}
          actions={
            authorizedNewPasses.length > 0 && (
              <Button icon={Plus} to={`/passes/${authorizedNewPasses[0].type}/new`}>
                New {authorizedNewPasses[0].short}
              </Button>
            )
          }
        />

        {/* 4 KPI summary cards for personal requests with type-wise partition */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Requests</span>
                <div className="flex items-center gap-1.5">
                  {typeFilter !== 'ALL' && (
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                      {typeFilter}
                    </span>
                  )}
                  <div className="rounded-lg bg-slate-100 text-slate-600 p-1.5"><Activity size={15} /></div>
                </div>
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{activeCounts.total ?? 0}</div>
            </div>
            {renderPartition('total', 'All submissions')}
          </div>
          <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Pending Review</span>
                <div className="flex items-center gap-1.5">
                  {typeFilter !== 'ALL' && (
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                      {typeFilter}
                    </span>
                  )}
                  <div className="rounded-lg bg-amber-50 text-amber-600 p-1.5"><Clock size={15} /></div>
                </div>
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold text-amber-600">{activeCounts.Pending ?? 0}</div>
            </div>
            {renderPartition('Pending', 'Awaiting approvers')}
          </div>
          <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Approved</span>
                <div className="flex items-center gap-1.5">
                  {typeFilter !== 'ALL' && (
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                      {typeFilter}
                    </span>
                  )}
                  <div className="rounded-lg bg-emerald-50 text-emerald-600 p-1.5"><CheckCircle2 size={15} /></div>
                </div>
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-600">{activeCounts.Approved ?? 0}</div>
            </div>
            {renderPartition('Approved', 'Ready for movement')}
          </div>
          <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition hover:-translate-y-0.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">Rejected / Hold</span>
                <div className="flex items-center gap-1.5">
                  {typeFilter !== 'ALL' && (
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                      {typeFilter}
                    </span>
                  )}
                  <div className="rounded-lg bg-rose-50 text-rose-600 p-1.5"><AlertCircle size={15} /></div>
                </div>
              </div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold text-rose-600">{activeCounts.Rejected ?? 0}</div>
            </div>
            {renderPartition('Rejected', 'Action required')}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5 items-start">
          {/* Quick Actions Panel */}
          <Card title="Raise a New Gate Pass" className="lg:col-span-2">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {authorizedNewPasses.map(({ type, label, short, icon: Icon, tone }) => (
                <button
                  key={type}
                  onClick={() => navigate(`/passes/${type}/new`)}
                  className="flex flex-col items-start gap-2 rounded-xl border border-slate-200/70 bg-white/80 p-3.5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-md group"
                >
                  <div className={`p-2 rounded-lg ${tone}`}>
                    <Icon size={18} />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-brand-700">
                      {short}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[130px]">{label}</div>
                  </div>
                </button>
              ))}
              {user?.role !== 'vendor' && (
                <button
                  onClick={() => navigate('/approvals')}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/30 p-3.5 text-left transition hover:border-amber-400 hover:bg-amber-50 group sm:col-span-2"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="p-2 rounded-lg text-amber-700 bg-amber-100/80">
                      <CheckSquare size={18} />
                    </div>
                    {(dash.data.pendingVisitors || 0) > 0 && (
                      <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        {dash.data.pendingVisitors} pending
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-amber-800">
                      Pending Approvals
                    </div>
                    <div className="text-[11px] text-slate-500">Review visitor requests &amp; approvals assigned to you</div>
                  </div>
                </button>
              )}
            </div>
          </Card>

          {/* Recent Requests Table */}
          <Card 
            title="My Recent Requests" 
            className="lg:col-span-3 min-w-0" 
            pad={false}
            actions={
              <button 
                onClick={() => navigate(`/passes/${typeFilter !== 'ALL' ? typeFilter : (authorizedNewPasses[0]?.type || 'NRGP')}`)} 
                className="text-xs font-semibold text-brand-600 hover:underline flex items-center gap-1"
              >
                View all <ChevronRight size={13} />
              </button>
            }
          >
            {/* Type-based filter pills for End-User Dashboard */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-100 bg-slate-50/50 px-4 py-2.5">
              {[{ type: 'ALL', short: 'All Types' }, ...authorizedNewPasses].map((opt) => {
                const active = typeFilter === opt.type
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setTypeFilter(opt.type)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-brand-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.short}
                  </button>
                )
              })}
            </div>

            {recent.data ? (
              <RecentPassList
                rows={recent.data.data.slice(0, 6)}
                empty={typeFilter === 'ALL' ? 'No requests yet — click above to raise your first pass.' : `No ${typeFilter} requests found.`}
                onSelect={setSelectedPassId}
              />
            ) : (
              <Loading />
            )}
          </Card>
        </div>

        <PassDetailModal
          passId={selectedPassId}
          open={!!selectedPassId}
          onClose={() => setSelectedPassId(null)}
          onChanged={() => { recent.reload(); dash.reload() }}
        />
      </>
    )
  }

  // Operational View (Admin, Approver, Security, Store)
  const s = dash.data.stats || {}
  const chartData = (dash.data.activity || []).map((a) => ({
    day: new Date(a.day).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' }),
    Inward: a.inward,
    NRGP: a.nrgp,
    RGP: a.rgp,
    Scrap: a.scrap,
  }))

  const renderOpPartition = (map, fallback) => {
    const entries = PASS_ACTIONS.map(({ type, short }) => ({ type, short, n: map?.[type] || 0 })).filter((x) => x.n > 0)
    if (!entries.length) return fallback
    return (
      <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
        {entries.map((e) => (
          <span
            key={e.type}
            className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
          >
            <span>{e.short}:</span>
            <span className="font-bold text-slate-800">{e.n}</span>
          </span>
        ))}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        crumbs={['Dashboard']}
        title={`${greeting()}, ${first} 👋`}
        subtitle={roleSubtitle}
        actions={
          <div className="flex items-center gap-2">
            {can('gate') && (
              <Button icon={QrCode} tone="secondary" to="/gate" size="sm">
                Scan Pass
              </Button>
            )}
            {can('NRGP') && (
              <Button icon={Plus} to="/passes/NRGP/new" size="sm">
                New Pass
              </Button>
            )}
          </div>
        }
      />

      {/* 4 Professional Operational Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Stat 1: Gate Passes Today */}
        <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition hover:-translate-y-0.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Passes Today</span>
              <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                <FileOutput size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{s.passesToday ?? 0}</div>
          </div>
          {renderOpPartition(
            s.todayByType,
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Plant-wide registered</span>
              <span className="font-medium text-blue-600">Active</span>
            </div>,
          )}
        </div>

        {/* Stat 2: Pending Approvals */}
        <div 
          onClick={() => can('approvals') && navigate('/approvals')}
          className={`rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition ${
            can('approvals') ? 'cursor-pointer hover:-translate-y-0.5 hover:ring-amber-300' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">Approvals Due</span>
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                <CheckSquare size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-amber-600">{s.pendingApprovals ?? 0}</div>
          </div>
          <div>
            <div className="mt-1 text-[11px] text-slate-400 truncate">
              {s.pendingPasses || 0} passes · {s.pendingVisitors || 0} visitors
            </div>
            {renderOpPartition(s.pendingByType, null)}
          </div>
        </div>

        {/* Stat 3: Visitors Today */}
        <div 
          onClick={() => can('visitors') && navigate('/visitors')}
          className={`rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition ${
            can('visitors') ? 'cursor-pointer hover:-translate-y-0.5 hover:ring-teal-300' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">Visitors</span>
              <div className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
                <Users size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{s.visitorsToday ?? 0}</div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <span className="h-2 w-2 rounded-full bg-teal-500 animate-pulse" />
            <span className="font-semibold text-teal-800">{s.visitorsInside ?? 0}</span> inside
            {s.pendingVisitors > 0 && (
              <span className="ml-auto rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                {s.pendingVisitors} pending
              </span>
            )}
          </div>
        </div>

        {/* Stat 4: Awaiting Gate Movement */}
        <div 
          onClick={() => can('gate') && navigate('/gate')}
          className={`rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 flex flex-col justify-between transition ${
            can('gate') ? 'cursor-pointer hover:-translate-y-0.5 hover:ring-brand-300' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand-700">Awaiting Gate</span>
              <div className="p-1.5 rounded-lg bg-brand-50 text-brand-600">
                <Truck size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-brand-700">{s.awaitingGate ?? 0}</div>
          </div>
          <div>
            <div className="mt-1 text-[11px] truncate">
              {s.rgpOverdue > 0 ? (
                <span className="font-semibold text-rose-600 flex items-center gap-1">
                  <AlertCircle size={12} /> {s.rgpOverdue} RGP overdue
                </span>
              ) : (
                <span className="text-slate-400">All RGPs on schedule</span>
              )}
            </div>
            {renderOpPartition(s.awaitingByType, null)}
          </div>
        </div>
      </div>

      {/* Main Grid: Activity Chart & Role-Specific Quick Actions */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: 7-Day Velocity Chart (8 cols) */}
        <Card title="Gate Pass Movement Velocity (Last 7 Days)" className="lg:col-span-8 min-w-0">
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="day" 
                  tick={{ fontSize: 11, fill: '#64748b' }} 
                  axisLine={false} 
                  tickLine={false} 
                />
                <YAxis 
                  allowDecimals={false} 
                  tick={{ fontSize: 11, fill: '#64748b' }} 
                  axisLine={false} 
                  tickLine={false} 
                  width={35} 
                />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
                <Bar dataKey="Inward" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="NRGP" stackId="outward" fill="#4b45e0" />
                <Bar dataKey="RGP" stackId="outward" fill="#6366f1" />
                <Bar dataKey="Scrap" stackId="outward" fill="#a855f7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Right: Quick Action Hub (4 cols) */}
        <div className="space-y-4 lg:col-span-4 min-w-0">
          {s.rgpOverdue > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 shadow-2xs">
              <AlarmClock size={18} className="shrink-0 text-amber-600 mt-0.5" />
              <div>
                <span className="font-bold">{s.rgpOverdue} RGP consignment(s) overdue</span>
                <p className="mt-0.5 text-[11px] text-amber-800">Return dates have elapsed without confirmed inward security clearance.</p>
              </div>
            </div>
          )}

          <Card title="Quick Operations">
            <div className="grid grid-cols-1 gap-2">
              {primaryQuickActions.map(({ title, desc, count, countLabel, icon: Icon, to, tone }) => (
                <button
                  key={to}
                  onClick={() => navigate(to)}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 transition text-left group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-2 rounded-lg ${tone}`}>
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 group-hover:text-brand-700 truncate">
                        {title}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{desc}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {count !== undefined && count > 0 && (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                        {count} {countLabel || ''}
                      </span>
                    )}
                    <ChevronRight size={14} className="text-slate-400 group-hover:text-slate-600" />
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Latest Gate Passes Table */}
      <Card 
        title="Recent Gate Passes & Dispatches" 
        className="mt-6 min-w-0" 
        pad={false}
        actions={
          <button 
            onClick={() => navigate('/passes/NRGP')} 
            className="text-xs font-semibold text-brand-600 hover:underline flex items-center gap-1"
          >
            All passes <ChevronRight size={13} />
          </button>
        }
      >
        {recent.data ? (
          <RecentPassList
            rows={recent.data.data}
            empty="No gate passes registered yet"
            onSelect={setSelectedPassId}
          />
        ) : (
          <Loading />
        )}
      </Card>

      <PassDetailModal
        passId={selectedPassId}
        open={!!selectedPassId}
        onClose={() => setSelectedPassId(null)}
        onChanged={() => { recent.reload(); dash.reload() }}
      />
    </>
  )
}
