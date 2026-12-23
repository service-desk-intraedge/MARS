import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, ArrowRight, ShieldCheck, FileText } from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { ROLE_LABELS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Input, Loading, PageHeader, Table, fmtDateTime, Tabs } from '../components/ui.jsx'

const ACTION_LABELS = {
  DIRECT_CREATE: 'Direct create',
  DELETE: 'Delete',
  USER_CREATE: 'User created',
  USER_ROLE_CHANGE: 'Role changed',
  USER_ACTIVATE: 'User activated',
  USER_DEACTIVATE: 'User deactivated',
  PERMISSIONS_CHANGE: 'Permissions changed',
}

const ENTITY_LABELS = {
  gate_pass: 'Gate Pass',
  store_movement: 'Store Movement',
  weighment: 'Weighbridge',
  user: 'User',
  role: 'Role',
}

function StatusPill({ status }) {
  if (!status || status === '—') return <span className="text-slate-400">—</span>

  const s = String(status).toUpperCase()
  let toneCls = 'bg-slate-100 text-slate-700 border-slate-200'

  if (s.includes('NOT RETURNED') || s.includes('PENDING') || s.includes('AWAIT') || s.includes('PROGRESS')) {
    toneCls = 'bg-amber-50 text-amber-700 border-amber-200'
  } else if (s.includes('RETURNED') || s.includes('APPROV') || s.includes('RESOLV') || s.includes('COMPLET') || s.includes('ACTIVAT')) {
    toneCls = 'bg-emerald-50 text-emerald-700 border-emerald-200'
  } else if (s.includes('OVERDUE') || s.includes('REJECT') || s.includes('DELET') || s.includes('DEACTIVAT')) {
    toneCls = 'bg-rose-50 text-rose-700 border-rose-200'
  } else if (s.includes('UAT') || s.includes('IN UAT')) {
    toneCls = 'bg-cyan-50 text-cyan-700 border-cyan-200'
  } else if (s.includes('NEW') || s.includes('OPEN') || s.includes('DIRECT') || s.includes('CHECKED IN') || s.includes('EXIT')) {
    toneCls = 'bg-blue-50 text-blue-700 border-blue-200'
  }

  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide border uppercase ${toneCls}`}>
      {status}
    </span>
  )
}

export function Audit() {
  const [tab, setTab] = useState('history')
  const [filters, setFilters] = useState({
    module: '',
    passType: '',
    companyCode: '',
    department: '',
    user: '',
    statusTo: '',
    overdue: false,
    from: '',
    to: '',
    q: '',
    role: '',
    action: '',
  })
  const [page, setPage] = useState(1)
  const pageSize = 20

  const query = qs({
    type: tab === 'logins' ? 'logins' : '',
    module: filters.module || undefined,
    passType: filters.passType || undefined,
    companyCode: filters.companyCode || undefined,
    department: filters.department || undefined,
    user: filters.user || undefined,
    statusTo: filters.statusTo || undefined,
    overdue: filters.overdue ? 'true' : undefined,
    role: filters.role || undefined,
    action: filters.action || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    q: filters.q || undefined,
  })

  const { data, error, reload, loading } = useApi(`/audit${query}`)

  const handleExportExcel = () => {
    const exportQs = qs({
      format: 'xlsx',
      module: filters.module || undefined,
      passType: filters.passType || undefined,
      companyCode: filters.companyCode || undefined,
      department: filters.department || undefined,
      user: filters.user || undefined,
      statusTo: filters.statusTo || undefined,
      overdue: filters.overdue ? 'true' : undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      q: filters.q || undefined,
    })
    window.open(`/api/v1/audit${exportQs}`, '_blank')
  }

  const items = data?.data || []
  const meta = data?.meta || {}

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))

  if (error) return <ErrorState error={error} onRetry={reload} />

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center text-xs font-medium uppercase tracking-wider text-slate-500">
            <span>GPMS</span>
            <span className="mx-2 text-slate-300">/</span>
            <span>ADMIN</span>
            <span className="mx-2 text-slate-300">/</span>
            <span>AUDIT LOG</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {tab === 'history' ? 'Status Change History' : 'Login History'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {tab === 'history'
              ? `${meta.total ?? items.length} status changes — for review or audit purposes`
              : 'Audit trail of user logins and sessions across all gates and web portals.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {tab === 'history' && (
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-all active:scale-[0.98]"
            >
              <Download size={16} />
              Export to Excel
            </button>
          )}
        </div>
      </div>

      <div className="mb-4 flex overflow-x-auto overflow-y-hidden no-scrollbar border-b border-slate-200">
        <button
          onClick={() => { setTab('history'); setPage(1); }}
          className={`flex items-center gap-2 border-b-2 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            tab === 'history'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <FileText size={16} />
          Status Change History
        </button>
        <button
          onClick={() => { setTab('logins'); setPage(1); }}
          className={`flex items-center gap-2 border-b-2 px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            tab === 'logins'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <ShieldCheck size={16} />
          Login History
        </button>
      </div>

      {tab === 'history' && (
        <Card className="mb-5 border border-slate-200 shadow-xs">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 items-end">
            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Module / Business</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.module}
                onChange={(e) => { setFilters({ ...filters, module: e.target.value }); setPage(1); }}
              >
                <option value="">All Businesses</option>
                {meta.modules?.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Type</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.passType}
                onChange={(e) => { setFilters({ ...filters, passType: e.target.value }); setPage(1); }}
              >
                <option value="">All Types</option>
                {(meta.types || ['NRGP', 'RGP', 'SCRAP', 'INWARD', 'STORE', 'VISITOR', 'WEIGHBRIDGE', 'ADMIN']).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Company Code</label>
              <input
                type="text"
                placeholder="All Company Codes"
                value={filters.companyCode}
                onChange={(e) => { setFilters({ ...filters, companyCode: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Plant / Department</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.department}
                onChange={(e) => { setFilters({ ...filters, department: e.target.value }); setPage(1); }}
              >
                <option value="">All Plants</option>
                {meta.departments?.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Changed By</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.user}
                onChange={(e) => { setFilters({ ...filters, user: e.target.value }); setPage(1); }}
              >
                <option value="">All Agents / Users</option>
                {meta.users?.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Moved To Status</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.statusTo}
                onChange={(e) => { setFilters({ ...filters, statusTo: e.target.value }); setPage(1); }}
              >
                <option value="">All Statuses (Moved To)</option>
                {meta.statuses?.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Search Pass / Reason</label>
              <input
                type="text"
                placeholder="Search ticket / pass..."
                value={filters.q}
                onChange={(e) => { setFilters({ ...filters, q: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-2 lg:col-span-2 flex items-center gap-2 mt-1">
              <span className="text-xs font-semibold text-slate-500 shrink-0">From</span>
              <input
                type="date"
                value={filters.from}
                onChange={(e) => { setFilters({ ...filters, from: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              />
              <span className="text-xs font-semibold text-slate-500 shrink-0">To</span>
              <input
                type="date"
                value={filters.to}
                onChange={(e) => { setFilters({ ...filters, to: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center mt-1">
              <label
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  filters.overdue
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={filters.overdue}
                  onChange={(e) => { setFilters({ ...filters, overdue: e.target.checked }); setPage(1); }}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span>Overdued Vehicles</span>
              </label>
            </div>

            <div className="sm:col-span-2 md:col-span-2 lg:col-span-2 flex items-center justify-end gap-3 mt-1 text-xs text-slate-500">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                  className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {tab === 'logins' && (
        <Card className="mb-5 border border-slate-200 shadow-xs">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 items-end">
            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Search User / Email</label>
              <input
                type="text"
                placeholder="Name, email, etc..."
                value={filters.q}
                onChange={(e) => { setFilters({ ...filters, q: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Role</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.role}
                onChange={(e) => { setFilters({ ...filters, role: e.target.value }); setPage(1); }}
              >
                <option value="">All Roles</option>
                {meta.roles?.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Department</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.department}
                onChange={(e) => { setFilters({ ...filters, department: e.target.value }); setPage(1); }}
              >
                <option value="">All Departments</option>
                {meta.departments?.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">Action Event</label>
              <select
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                value={filters.action}
                onChange={(e) => { setFilters({ ...filters, action: e.target.value }); setPage(1); }}
              >
                <option value="">All Actions</option>
                <option value="USER_LOGIN">Login</option>
                <option value="USER_LOGOUT">Logout</option>
              </select>
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">From Date</label>
              <input
                type="date"
                value={filters.from}
                onChange={(e) => { setFilters({ ...filters, from: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block mb-1 text-xs font-semibold text-slate-600">To Date</label>
              <input
                type="date"
                value={filters.to}
                onChange={(e) => { setFilters({ ...filters, to: e.target.value }); setPage(1); }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-3 lg:col-span-6 flex items-center justify-end gap-3 mt-1 text-xs text-slate-500">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage(page + 1)}
                  className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card pad={false} className="border border-slate-200 overflow-hidden">
        {loading && !data ? (
          <Loading />
        ) : tab === 'logins' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Department</th>
                  <th className="px-5 py-3.5">Action Event</th>
                  <th className="px-5 py-3.5">Session Status</th>
                  <th className="px-5 py-3.5">IP Address</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-400">
                      No login records found matching the selected criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((r, i) => (
                    <tr key={r.id || i} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-800">{r.actor}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{r.email}</div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                          {r.role || 'System User'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-600">
                        {r.department || '—'}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {r.action === 'USER_LOGOUT' ? (
                          <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200">
                            LOGOUT
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200">
                            LOGIN
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {r.sessionStatus === 'ACTIVE' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Active Now
                          </span>
                        ) : r.sessionStatus === 'LOGGED_OUT' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            Logged Out
                          </span>
                        ) : r.sessionStatus === 'ACCOUNT_INACTIVE' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 border border-rose-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            Inactive User
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 border border-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                            Session Expired
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                          {r.ip}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 font-medium">
                        {fmtDateTime(r.at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-5 py-3.5">Ticket</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5">Title</th>
                  <th className="px-5 py-3.5">Business / Company Code / Plant</th>
                  <th className="px-5 py-3.5">Transition</th>
                  <th className="px-5 py-3.5">Changed By</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Changed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-400">
                      No status changes found matching the selected criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((r, i) => (
                    <tr key={r.id || i} className={`transition-colors ${i % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-brand-50/40`}>
                      <td className="px-5 py-3.5 font-bold text-slate-800 whitespace-nowrap">
                        <div>{r.ticket}</div>
                        {r.vehicleNo && (
                          <div className="mt-0.5 text-[10px] font-mono font-medium text-slate-500">{r.vehicleNo}</div>
                        )}
                        {r.isOverdue && (
                          <span className="mt-1 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase bg-rose-100 text-rose-700 border border-rose-200">
                            OVERDUE
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700 border border-brand-200">
                          {r.passType || r.module || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 max-w-[240px]">
                        <div className="font-medium text-slate-800 truncate" title={r.title || r.ticket}>
                          {r.title || '—'}
                        </div>
                        {r.reason && (
                          <div className="mt-0.5 text-[11px] text-slate-500 truncate" title={r.reason}>
                            {r.reason}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 max-w-[220px]">
                        <div className="font-medium text-slate-700">{r.module || 'GPMS'}</div>
                        <div className="text-[11px] text-indigo-600 font-mono">
                          {r.companyCode ? `${r.companyCode} · ` : ''}{r.department || 'General'}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <StatusPill status={r.transition?.from || '—'} />
                          <ArrowRight size={12} className="text-slate-400 shrink-0" />
                          <StatusPill status={r.transition?.to || '—'} />
                        </div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{r.changedBy}</div>
                        {r.changedByRole && (
                          <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                            {r.changedByRole}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 font-medium">
                        {fmtDateTime(r.changedAt || r.at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

export function Notifications() {
  const navigate = useNavigate()
  const { data, error, reload } = useApi('/notifications')
  if (error) return <ErrorState error={error} onRetry={reload} />
  const open = async (n) => {
    if (!n.isRead) await api.post(`/notifications/${n.id}/read`)
    if (n.link) navigate(n.link)
    else reload()
  }
  return (
    <>
      <PageHeader crumbs={['Notifications']} title="Notifications" subtitle="Status changes on your requests and items awaiting your action." actions={<Button tone="secondary" onClick={() => api.post('/notifications/read-all').then(reload)}>Mark all as read</Button>} />
      <Card pad={false}>
        {!data ? <Loading /> : data.data.length === 0 ? <div className="p-10 text-center text-sm text-slate-400">No notifications</div> : data.data.map((n) => (
          <button key={n.id} onClick={() => open(n)} className={`flex w-full items-start gap-3 border-b border-slate-100 px-5 py-3.5 text-left last:border-0 hover:bg-slate-50 ${n.isRead ? '' : 'bg-brand-50/40'}`}>
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.isRead ? 'bg-slate-300' : 'bg-brand-600'}`} />
            <div className="text-sm">
              <div className={n.isRead ? 'text-slate-600' : 'font-medium text-slate-900'}>{n.message}</div>
              <div className="text-xs text-slate-400">{fmtDateTime(n.at)}</div>
            </div>
          </button>
        ))}
      </Card>
    </>
  )
}

export function Profile() {
  const { user, refreshUser, toast } = useAuth()
  const [f, setF] = useState({ name: user.name, phone: user.phone || '', department: user.department || '' })
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [pwErrors, setPwErrors] = useState({})
  const [activeTab, setActiveTab] = useState('profile') // 'profile' | 'security'

  const saveProfile = async () => {
    try {
      await api.patch('/auth/me', { name: f.name, phone: f.phone || null, department: f.department || null })
      await refreshUser()
      setErrors({})
      toast('Profile information updated successfully')
    } catch (err) {
      setErrors(err.fields || {})
      toast(err.message, 'error')
    }
  }

  const changePassword = async () => {
    if (pw.newPassword !== pw.confirm) return setPwErrors({ confirm: 'Passwords do not match' })
    try {
      await api.post('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword })
      setPw({ currentPassword: '', newPassword: '', confirm: '' })
      setPwErrors({})
      toast('Password changed successfully')
    } catch (err) {
      setPwErrors(err.status === 400 && !Object.keys(err.fields).length ? { currentPassword: err.message } : err.fields)
    }
  }

  const initials = user.name
    ? user.name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U'

  return (
    <>
      <PageHeader
        crumbs={['Account', 'My Profile']}
        title="My Profile & Security"
        subtitle="Manage your personal information, contact coordinates, and password credentials."
      />

      {/* Account Overview Header Banner */}
      <div className="mb-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-xl font-bold text-white shadow-md shadow-blue-500/20">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{user.name}</h2>
                <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200 uppercase">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono">
                <span>{user.email}</span>
                {user.department && (
                  <>
                    <span>·</span>
                    <span className="font-sans font-medium text-slate-600">{user.department} Department</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'profile'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Account Details
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'security'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Password & Security
            </button>
          </div>
        </div>
      </div>

      {/* Tab 1: Profile Details */}
      {activeTab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Personal Information" className="lg:col-span-2 shadow-xs">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full Name" required error={errors.name}>
                  <Input
                    placeholder="Enter your full name"
                    value={f.name}
                    onChange={(e) => setF({ ...f, name: e.target.value })}
                  />
                </Field>

                <Field label="Phone / Mobile" error={errors.phone}>
                  <Input
                    placeholder="+91 98765 43210"
                    value={f.phone}
                    onChange={(e) => setF({ ...f, phone: e.target.value })}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Department / Division" error={errors.department}>
                  <Input
                    placeholder="e.g. IT, Production, Security, Stores"
                    value={f.department}
                    onChange={(e) => setF({ ...f, department: e.target.value })}
                  />
                </Field>

                <Field
                  label="Work Email Address"
                  hint="Linked to your credentials — contact an Admin to update"
                >
                  <Input readOnly value={user.email} className="bg-slate-50 font-mono text-slate-600" />
                </Field>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Button onClick={saveProfile}>Save Changes</Button>
              </div>
            </div>
          </Card>

          <Card title="Role & Permission Summary" className="shadow-xs">
            <div className="space-y-3.5 text-xs">
              <div>
                <span className="text-slate-400 block font-medium uppercase tracking-wider text-[10px]">
                  Assigned System Role
                </span>
                <span className="mt-0.5 inline-block font-semibold text-slate-800 text-sm">
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-400 block font-medium uppercase tracking-wider text-[10px]">
                  Account Status
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Active Account
                </span>
              </div>

              {user.role === 'security' && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 block font-medium uppercase tracking-wider text-[10px]">
                    Authorized Gates
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(user.gatePermissions || ['Gate 1', 'Gate 2', 'Gate 3']).map((g) => (
                      <span key={g} className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 text-slate-500 leading-relaxed text-[11px]">
                Your role configurations determine which gate passes, weighing slips, and registers you are authorized to create or approve.
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Security & Password */}
      {activeTab === 'security' && (
        <div className="max-w-2xl">
          <Card title="Update Password Credentials" className="shadow-xs">
            <div className="space-y-4">
              <Field label="Current Password" required error={pwErrors.currentPassword}>
                <Input
                  type="password"
                  placeholder="Enter current password"
                  autoComplete="current-password"
                  value={pw.currentPassword}
                  onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="New Password"
                  required
                  error={pwErrors.newPassword}
                  hint="At least 8 characters with letters & numbers"
                >
                  <Input
                    type="password"
                    placeholder="New secure password"
                    autoComplete="new-password"
                    value={pw.newPassword}
                    onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                  />
                </Field>

                <Field label="Confirm New Password" required error={pwErrors.confirm}>
                  <Input
                    type="password"
                    placeholder="Re-type new password"
                    autoComplete="new-password"
                    value={pw.confirm}
                    onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                  />
                </Field>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <Button onClick={changePassword}>Update Password</Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </>
  )
}
