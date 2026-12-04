import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Info, Save, Search, ShieldCheck, Users } from 'lucide-react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { PageHeader, Card, Button, Loading } from '../components/ui.jsx'

const ROLE_BADGE_COLORS = {
  admin: 'bg-purple-100 text-purple-800 border-purple-200',
  approver: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  security: 'bg-amber-100 text-amber-800 border-amber-200',
  store: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  user: 'bg-slate-100 text-slate-700 border-slate-200',
  vendor: 'bg-sky-100 text-sky-800 border-sky-200',
}

export default function Workflows() {
  const { toast } = useAuth()
  const [roles, setRoles] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [initialIds, setInitialIds] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = () => {
    setLoading(true)
    api
      .get('/workflows')
      .then((res) => {
        const nextRoles = res?.roles || []
        setRoles(nextRoles)
        const enabled = (res?.users || [])
          .filter((u) => u.role !== 'vendor' && u.role !== 'admin' && u.isPassApprover)
          .map((u) => Number(u.id))
        setSelectedIds(enabled)
        setInitialIds(enabled)
      })
      .catch((e) => toast(e.message || 'Failed to load approval workflows', 'error'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const toggleApprover = (userId) => {
    const id = Number(userId)
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const isDirty =
    selectedIds.length !== initialIds.length ||
    selectedIds.some((id) => !initialIds.includes(id))

  const saveApprovers = async () => {
    setSaving(true)
    try {
      const res = await api.put('/workflows/approvers', { approverIds: selectedIds })
      const saved = (res?.approverIds || []).map(Number)
      setSelectedIds(saved)
      setInitialIds(saved)
      toast('Gate pass approver permissions updated', 'info')
      load()
    } catch (e) {
      toast(e.message || 'Failed to save approver permissions', 'error')
    } finally {
      setSaving(false)
    }
  }

  const q = search.trim().toLowerCase()
  const filterUsers = (users) => {
    if (!q) return users || []
    return (users || []).filter(
      (u) =>
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.department?.toLowerCase().includes(q),
    )
  }

  const approverRole = roles.find((r) => r.code === 'approver')
  const approverUsers = useMemo(() => filterUsers(approverRole?.users), [approverRole, q])
  const otherRoles = useMemo(
    () =>
      roles
        .filter((r) => r.code !== 'approver' && (r.users || []).length > 0)
        .map((r) => ({ ...r, filteredUsers: filterUsers(r.users) }))
        .filter((r) => !q || r.filteredUsers.length > 0),
    [roles, q],
  )

  const selectAllApprovers = () => {
    const approverIdsOnly = (approverRole?.users || []).map((u) => Number(u.id))
    setSelectedIds((prev) => [...new Set([...prev, ...approverIdsOnly])])
  }

  const clearAllApprovers = () => {
    const approverIdSet = new Set((approverRole?.users || []).map((u) => Number(u.id)))
    setSelectedIds((prev) => prev.filter((id) => !approverIdSet.has(id)))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={['Administration', 'Approval Workflow']}
        title="Approval Workflow"
        subtitle="Check any employee across any role or department to authorize them as a gate pass approver."
        actions={
          <Button icon={Save} onClick={saveApprovers} disabled={saving || loading || !isDirty}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        }
      />

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900 flex items-start gap-3">
        <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-medium">
            How approvals work ({selectedIds.length} {selectedIds.length === 1 ? 'approver' : 'approvers'} active)
          </p>
          <p className="text-xs text-indigo-800 leading-relaxed">
            <strong>Gate Passes (NRGP, RGP, Scrap, Store):</strong> Check any employee below — from Approvers or any
            other internal role/department — to allow them to receive approval notifications and approve/reject all
            gate passes while keeping their primary role access. Inward gate passes route directly to Security.{' '}
            <strong>Visitor Passes:</strong> Keep the existing workflow — either the selected{' '}
            <strong>Host</strong> or <strong>Security</strong> can approve, and only they are notified.
          </p>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee by name, email, or department..."
          className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
        />
      </div>

      {loading ? (
        <Loading label="Loading roles and users…" />
      ) : (
        <div className="space-y-6">
          {approverRole && (!q || approverUsers.length > 0) && (
            <Card pad={false} className="overflow-hidden border-indigo-200">
              <div className="px-5 py-4 bg-gradient-to-r from-indigo-50 to-white border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-slate-900">{approverRole.name}</h2>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                        {(approverRole.users || []).filter((u) => selectedIds.includes(Number(u.id))).length} of{' '}
                        {(approverRole.users || []).length} enabled
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Primary Approvers — check to authorize approving all gate pass types (NRGP, RGP, Scrap, Store).
                    </p>
                  </div>
                </div>
                {(approverRole.users || []).length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button tone="secondary" size="sm" onClick={selectAllApprovers}>
                      Select All
                    </Button>
                    <Button tone="secondary" size="sm" onClick={clearAllApprovers}>
                      Clear
                    </Button>
                  </div>
                )}
              </div>

              <div className="p-5">
                {approverUsers.length === 0 ? (
                  <p className="text-sm text-slate-500">No matching users in the Approver role.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {approverUsers.map((u) => {
                      const checked = selectedIds.includes(Number(u.id))
                      return (
                        <label
                          key={u.id}
                          className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                            checked
                              ? 'border-indigo-400 bg-indigo-50/60 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            checked={checked}
                            onChange={() => toggleApprover(u.id)}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-slate-900 truncate">{u.name}</span>
                              {checked && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                            </div>
                            <p className="text-xs text-slate-500 truncate">{u.email}</p>
                            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                              {u.department && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                  {u.department}
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${
                                  checked ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {checked ? 'Can approve all passes' : 'Approval disabled'}
                              </span>
                            </div>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            </Card>
          )}

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">
                Other Roles &amp; Departments (Assign Additional Approvers)
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {otherRoles.map((role) => {
                const isVendorRole = role.code === 'vendor'
                const isAdminRole = role.code === 'admin'
                const enabledCount = isAdminRole
                  ? role.filteredUsers.length
                  : role.filteredUsers.filter((u) => selectedIds.includes(Number(u.id))).length
                return (
                  <Card key={role.id} pad={false} className="overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                              ROLE_BADGE_COLORS[role.code] || 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {role.name}
                          </span>
                          <span className="text-xs text-slate-500">
                            {role.filteredUsers.length} {role.filteredUsers.length === 1 ? 'user' : 'users'}
                          </span>
                          {!isVendorRole && enabledCount > 0 && (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                              {isAdminRole ? 'Default access' : `${enabledCount} approver${enabledCount === 1 ? '' : 's'}`}
                            </span>
                          )}
                        </div>
                        {role.description && (
                          <p className="text-xs text-slate-500 mt-1">{role.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {role.filteredUsers.map((u) => {
                        const checked = isAdminRole || selectedIds.includes(Number(u.id))
                        if (isVendorRole) {
                          return (
                            <div key={u.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate">{u.name}</div>
                                <div className="text-xs text-slate-500 truncate">{u.email}</div>
                              </div>
                              <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 shrink-0">
                                External Vendor
                              </span>
                            </div>
                          )
                        }
                        if (isAdminRole) {
                          return (
                            <div key={u.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm bg-purple-50/30">
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 opacity-70 cursor-not-allowed shrink-0"
                                  checked
                                  disabled
                                />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 truncate flex items-center gap-1.5">
                                    <span className="truncate">{u.name}</span>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                  </div>
                                  <div className="text-xs text-slate-500 truncate">{u.email}</div>
                                </div>
                              </div>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 shrink-0">
                                Default Access
                              </span>
                            </div>
                          )
                        }
                        return (
                          <label
                            key={u.id}
                            className={`px-4 py-2.5 flex items-center justify-between gap-3 text-sm cursor-pointer transition-colors ${
                              checked ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                                checked={checked}
                                onChange={() => toggleApprover(u.id)}
                              />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate flex items-center gap-1.5">
                                  <span className="truncate">{u.name}</span>
                                  {checked && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                                </div>
                                <div className="text-xs text-slate-500 truncate">{u.email}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {u.department && (
                                <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                  {u.department}
                                </span>
                              )}
                              {checked && (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700">
                                  Approver
                                </span>
                              )}
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </Card>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
