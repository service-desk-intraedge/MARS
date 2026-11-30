import { useState, useMemo } from 'react'
import { Shield, ShieldCheck, Lock, Check, Search, Filter } from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Card, ErrorState, Loading, PageHeader } from '../components/ui.jsx'

export default function Roles() {
  const { toast, refreshUser } = useAuth()
  const { data, error, reload, setData } = useApi('/roles')
  const [saving, setSaving] = useState(null)
  const [q, setQ] = useState('')
  const [groupFilter, setGroupFilter] = useState('ALL')
  const [activeMobileRole, setActiveMobileRole] = useState('')

  // Default active mobile role once data loads
  const selectedRole = activeMobileRole || (data?.roles?.[0]?.code || 'requester')

  // Extract unique screen groups
  const groups = useMemo(() => {
    if (!data?.screens) return ['ALL']
    const set = new Set()
    data.screens.forEach((s) => {
      if (s.group) set.add(s.group)
    })
    return ['ALL', ...Array.from(set)]
  }, [data])

  // Filtered screens
  const filteredScreens = useMemo(() => {
    if (!data?.screens) return []
    return data.screens.filter((s) => {
      if (groupFilter !== 'ALL' && s.group !== groupFilter) return false
      if (q) {
        const query = q.toLowerCase()
        const matches = s.name.toLowerCase().includes(query) || (s.group && s.group.toLowerCase().includes(query))
        if (!matches) return false
      }
      return true
    })
  }, [data, groupFilter, q])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <Loading />

  const toggle = async (role, screen) => {
    const current = data.permissions[role] || []
    const next = current.includes(screen) ? current.filter((s) => s !== screen) : [...current, screen]
    setSaving(`${role}:${screen}`)
    try {
      await api.put(`/roles/${role}/permissions`, { screens: next })
      setData({ ...data, permissions: { ...data.permissions, [role]: next } })
      toast('Permission updated successfully', 'info')
      refreshUser()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(null)
    }
  }

  // Quick batch toggles per role for visible screens
  const toggleAllForRole = async (roleCode) => {
    const current = data.permissions[roleCode] || []
    const visibleCodes = filteredScreens.map((s) => s.code)
    const allChecked = visibleCodes.every((c) => current.includes(c))
    
    let next
    if (allChecked) {
      // Uncheck all visible except locked admin screens
      next = current.filter((c) => !visibleCodes.includes(c) || (roleCode === 'admin' && ['users', 'roles'].includes(c)))
    } else {
      // Check all visible
      next = Array.from(new Set([...current, ...visibleCodes]))
    }

    setSaving(`batch:${roleCode}`)
    try {
      await api.put(`/roles/${roleCode}/permissions`, { screens: next })
      setData({ ...data, permissions: { ...data.permissions, [roleCode]: next } })
      toast(`Updated permissions for ${roleCode}`, 'info')
      refreshUser()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(null)
    }
  }

  return (
    <>
      <PageHeader
        crumbs={['Admin', 'Roles & Permissions']}
        title="Role & Permission Matrix"
        subtitle="Configure module access, feature authorization, and operational boundaries across user roles."
      />

      {/* Role Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 mb-6">
        {data.roles.map((r) => {
          const permCount = (data.permissions[r.code] || []).length
          const totalScreens = data.screens.length
          const isSuperAdmin = r.code === 'admin'
          return (
            <div
              key={r.code}
              className={`rounded-xl border p-3.5 transition-all ${
                isSuperAdmin
                  ? 'border-indigo-200 bg-indigo-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {r.code}
                </span>
                {isSuperAdmin ? (
                  <ShieldCheck size={14} className="text-indigo-600" />
                ) : (
                  <Shield size={14} className="text-slate-400" />
                )}
              </div>
              <div className="mt-1.5 font-bold text-slate-800 text-sm truncate" title={r.name}>
                {r.name}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span>{r.userCount} users</span>
                <span className="font-semibold text-slate-700">
                  {isSuperAdmin ? 'Full Access' : `${permCount}/${totalScreens}`}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Top Filter and Search Bar */}
      <Card className="mb-5 border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 mr-1">
              Modules:
            </span>
            {groups.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setGroupFilter(grp)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  groupFilter === grp
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-64">
            <input
              type="text"
              placeholder="Search screen or module..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none placeholder:text-slate-400"
            />
          </div>
        </div>
      </Card>

      {/* Permission Matrix Table & Mobile Card View */}
      <Card pad={false} className="border border-slate-200 overflow-hidden shadow-xs">
        {/* Mobile View (< sm): Selectable Role Tabs & Clean Screen Permission List */}
        <div className="block sm:hidden">
          {/* Mobile Role Switcher Tabs */}
          <div className="border-b border-slate-200 bg-slate-50/80 p-3">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Viewing Role:
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {data.roles.map((r) => {
                const isActive = r.code === selectedRole
                return (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setActiveMobileRole(r.code)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {r.name}
                  </button>
                )
              })}
            </div>

            {/* Role Summary & Batch Toggle */}
            {(() => {
              const activeRoleObj = data.roles.find((r) => r.code === selectedRole) || data.roles[0]
              const current = data.permissions[selectedRole] || []
              const visibleCodes = filteredScreens.map((s) => s.code)
              const allChecked = visibleCodes.length > 0 && visibleCodes.every((c) => current.includes(c))
              const isSuperAdmin = selectedRole === 'admin'

              return (
                <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                  <div className="text-slate-600 font-medium">
                    <span className="font-bold text-slate-900">{activeRoleObj?.name}</span> ({activeRoleObj?.userCount} users)
                  </div>
                  {!isSuperAdmin && visibleCodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleAllForRole(selectedRole)}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                    >
                      {allChecked ? 'Deselect All' : 'Select All'}
                    </button>
                  )}
                </div>
              )
            })()}
          </div>

          {/* Screen Check Items */}
          <div className="divide-y divide-slate-100">
            {filteredScreens.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-400">
                No screens found matching the selected module or filter.
              </div>
            ) : (
              filteredScreens.map((s, idx) => {
                const isGranted = (data.permissions[selectedRole] || []).includes(s.code)
                const locked = selectedRole === 'admin' && ['users', 'roles'].includes(s.code)
                const isSuperAdmin = selectedRole === 'admin'

                return (
                  <label
                    key={s.code}
                    className={`p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors active:bg-slate-100 ${
                      idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {s.group && (
                        <span className="mb-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-slate-600 border border-slate-200/60">
                          {s.group}
                        </span>
                      )}
                      <div className="font-semibold text-slate-800 text-xs truncate">{s.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{s.code}</div>
                    </div>

                    <div className="shrink-0 flex items-center">
                      <input
                        type="checkbox"
                        disabled={locked || saving !== null}
                        checked={isGranted}
                        onChange={() => toggle(selectedRole, s.code)}
                        className={`h-5 w-5 rounded transition-all ${
                          locked
                            ? 'accent-slate-400 cursor-not-allowed opacity-60'
                            : isSuperAdmin
                            ? 'accent-indigo-600'
                            : 'accent-blue-600'
                        }`}
                      />
                    </div>
                  </label>
                )
              })
            )}
          </div>
        </div>

        {/* Desktop View (>= sm): Full Multi-Role Matrix Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-xs text-left min-w-max">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                <th className="px-6 py-4 w-72">Screen / Feature</th>
                {data.roles.map((r) => {
                  const visibleCodes = filteredScreens.map((s) => s.code)
                  const current = data.permissions[r.code] || []
                  const allChecked = visibleCodes.length > 0 && visibleCodes.every((c) => current.includes(c))
                  const isSuperAdmin = r.code === 'admin'
                  return (
                    <th key={r.code} className="px-4 py-4 text-center">
                      <div className="font-bold text-slate-800 text-xs">{r.name}</div>
                      <div className="mt-1 flex items-center justify-center gap-1.5">
                        <span className="text-[10px] font-normal text-slate-400">
                          {r.userCount} {r.userCount === 1 ? 'user' : 'users'}
                        </span>
                        {!isSuperAdmin && visibleCodes.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleAllForRole(r.code)}
                            className="text-[10px] text-blue-600 hover:underline font-semibold ml-1"
                            title="Toggle all visible screens for this role"
                          >
                            ({allChecked ? 'none' : 'all'})
                          </button>
                        )}
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredScreens.length === 0 ? (
                <tr>
                  <td colSpan={data.roles.length + 1} className="px-6 py-12 text-center text-sm text-slate-400">
                    No screens found matching the selected module or filter.
                  </td>
                </tr>
              ) : (
                filteredScreens.map((s, i) => {
                  const isNewGroup = i === 0 || filteredScreens[i - 1].group !== s.group
                  return (
                    <tr
                      key={s.code}
                      className={`transition-colors ${i % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-brand-50/40`}
                    >
                      <td className="px-6 py-3.5">
                        {isNewGroup && (
                          <div className="mb-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-slate-600">
                            {s.group}
                          </div>
                        )}
                        <div className="font-semibold text-slate-800 text-xs">{s.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">{s.code}</div>
                      </td>

                      {data.roles.map((r) => {
                        const isGranted = (data.permissions[r.code] || []).includes(s.code)
                        const locked = r.code === 'admin' && ['users', 'roles'].includes(s.code)
                        const isSuperAdmin = r.code === 'admin'

                        return (
                          <td key={r.code} className="px-4 py-3.5 text-center align-middle">
                            <label className="inline-flex items-center justify-center cursor-pointer">
                              <input
                                type="checkbox"
                                aria-label={`${r.name}: ${s.name}`}
                                disabled={locked || saving !== null}
                                title={
                                  locked
                                    ? 'Super Admin permanently retains user and role permissions'
                                    : `Toggle ${s.name} for ${r.name}`
                                }
                                checked={isGranted}
                                onChange={() => toggle(r.code, s.code)}
                                className={`h-4 w-4 rounded transition-all ${
                                  locked
                                    ? 'accent-slate-400 cursor-not-allowed opacity-60'
                                    : isSuperAdmin
                                    ? 'accent-indigo-600'
                                    : 'accent-blue-600'
                                }`}
                              />
                            </label>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
