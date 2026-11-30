import { useState, useMemo } from 'react'
import { Pencil, UserPlus, Search, UserCheck, UserX, Shield } from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { ROLE_LABELS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, fmtDateTime } from '../components/ui.jsx'

export default function Users() {
  const { user: me, toast } = useAuth()
  const list = useApi('/users')
  const vendors = useApi('/masters/vendors?active=true')
  const [edit, setEdit] = useState(null)
  const [errors, setErrors] = useState({})
  
  // Filters state
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 15

  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />

  const allUsers = list.data?.data || []

  // Dynamic filter options
  const departments = useMemo(() => {
    const set = new Set()
    allUsers.forEach((u) => {
      if (u.department && u.department.trim()) set.add(u.department.trim())
    })
    return Array.from(set).sort()
  }, [allUsers])

  const filteredUsers = useMemo(() => {
    return allUsers.filter((u) => {
      if (q) {
        const query = q.toLowerCase()
        const matches =
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query) ||
          (u.department && u.department.toLowerCase().includes(query)) ||
          (u.phone && u.phone.toLowerCase().includes(query))
        if (!matches) return false
      }
      if (roleFilter && u.role !== roleFilter) return false
      if (deptFilter && u.department !== deptFilter) return false
      if (statusFilter) {
        if (statusFilter === 'active' && !u.isActive) return false
        if (statusFilter === 'inactive' && u.isActive) return false
        if (statusFilter === 'pending' && !(u.selfRegistered && !u.isActive)) return false
      }
      return true
    })
  }, [allUsers, q, roleFilter, deptFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize))
  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredUsers.slice(start, start + pageSize)
  }, [filteredUsers, page, pageSize])

  const pendingReg = allUsers.filter((u) => !u.isActive && u.selfRegistered).length

  const save = async () => {
    const cleanPhone = (edit.phone || '').trim().replace(/\D/g, '')
    if (cleanPhone && cleanPhone.length !== 10) {
      setErrors({ phone: 'Enter a valid 10-digit mobile number' })
      return
    }
    const body = {
      name: edit.name,
      email: edit.email,
      role: edit.role,
      department: edit.department || null,
      phone: cleanPhone || null,
      vendorId: edit.role === 'vendor' ? Number(edit.vendorId) || null : null,
      gatePermissions: edit.role === 'security' ? edit.gatePermissions || [] : [],
    }
    try {
      const res = edit.id ? await api.put(`/users/${edit.id}`, body) : await api.post('/users', body)
      toast(edit.id ? 'User updated' : `User created — a set-password link was emailed to ${res.email}`)
      if (res.devInviteLink) console.info('Invite link (development only):', res.devInviteLink)
      setEdit(null)
      list.reload()
    } catch (err) {
      setErrors(err.status === 409 ? { email: 'This email is already registered' } : err.fields)
      if (err.status !== 409 && !Object.keys(err.fields).length) toast(err.message, 'error')
    }
  }

  const toggle = async (u) => {
    try {
      await api.patch(`/users/${u.id}/active`, { isActive: !u.isActive })
      toast(`${u.name} ${u.isActive ? 'deactivated' : 'activated'}`)
      list.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <PageHeader
        crumbs={['Admin', 'Users']}
        title="User Management"
        subtitle={
          pendingReg
            ? `${pendingReg} self-registration(s) awaiting activation.`
            : 'Add users, assign roles, departments and control system access.'
        }
        actions={
          <Button
            icon={UserPlus}
            onClick={() => {
              setErrors({})
              setEdit({ role: 'requester' })
            }}
          >
            Add User
          </Button>
        }
      />

      {/* Professional Top Filters */}
      <Card className="mb-5 border border-slate-200 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 items-end">
          <div>
            <label className="block mb-1 text-xs font-semibold text-slate-600">Search User</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search name, email, department…"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setPage(1)
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="block mb-1 text-xs font-semibold text-slate-600">Filter by Role</label>
            <select
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Roles</option>
              {Object.entries(ROLE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block mb-1 text-xs font-semibold text-slate-600">Filter by Department</label>
            <select
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block mb-1 text-xs font-semibold text-slate-600">Status</label>
            <select
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="pending">Awaiting Activation</option>
            </select>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-800">{filteredUsers.length}</strong> user accounts
          </span>
          <div className="flex items-center gap-2">
            <span>
              Page {page} of {totalPages}
            </span>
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

      {/* Users Table / Mobile Cards */}
      <Card pad={false} className="border border-slate-200 overflow-hidden shadow-xs">
        {!list.data ? (
          <Loading />
        ) : (
          <>
            {/* Mobile Card-Based List View (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100">
              {paginatedUsers.length === 0 ? (
                <div className="px-5 py-12 text-center text-sm text-slate-400">
                  No user accounts found matching the selected filters.
                </div>
              ) : (
                paginatedUsers.map((u, idx) => (
                  <div
                    key={u.id}
                    className={`p-4 transition flex flex-col gap-2.5 ${
                      idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    {/* Top Row: User Name & Email + Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-slate-900 truncate">{u.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">{u.email}</div>
                      </div>
                      <div className="shrink-0">
                        {!u.isActive && u.selfRegistered ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Awaiting Activation
                          </span>
                        ) : u.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                            Inactive
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle Details Grid: Role, Dept, Last Login */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Role</span>
                        <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 uppercase mt-0.5">
                          {ROLE_LABELS[u.role] || u.role}
                        </span>
                        {u.vendorName && (
                          <div className="mt-0.5 text-[10px] text-slate-500 truncate" title={u.vendorName}>
                            {u.vendorName}
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Department</span>
                        <span className="font-semibold text-slate-700 text-xs block truncate mt-0.5">
                          {u.department || '—'}
                        </span>
                      </div>

                      <div className="col-span-2 pt-1 border-t border-slate-200/50 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Last Sign-in:</span>
                        <span className="font-medium text-slate-700">
                          {u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never'}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Row: Actions */}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100/80">
                      <button
                        type="button"
                        onClick={() => {
                          setErrors({})
                          setEdit(u)
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={u.id === me.id}
                        onClick={() => toggle(u)}
                        className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition shadow-2xs disabled:opacity-40 ${
                          u.isActive
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table View (>= sm) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3.5">Name</th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5">Department</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Last Sign-in</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-400">
                        No user accounts found matching the selected filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((u, idx) => (
                      <tr
                        key={u.id}
                        className={`transition-colors ${idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-brand-50/40`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-800">{u.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{u.email}</div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 border border-blue-200 uppercase tracking-wide">
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                          {u.vendorName && (
                            <div className="mt-1 text-[10px] text-slate-400 truncate max-w-[180px]">
                              {u.vendorName}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap font-medium text-slate-600">
                          {u.department || '—'}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-500 font-medium">
                          {u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never'}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {!u.isActive && u.selfRegistered ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                              Awaiting Activation
                            </span>
                          ) : u.isActive ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setErrors({})
                                setEdit(u)
                              }}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            >
                              <Pencil size={13} />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={u.id === me.id}
                              onClick={() => toggle(u)}
                              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                                u.isActive
                                  ? 'text-rose-600 hover:bg-rose-50'
                                  : 'text-emerald-700 hover:bg-emerald-50 font-semibold'
                              }`}
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Edit / Create User Modal */}
      <Modal
        open={!!edit}
        title={edit?.id ? 'Edit User Account' : 'Add New User Account'}
        wide
        onClose={() => setEdit(null)}
        footer={
          <div className="flex w-full items-center justify-between">
            <span className="text-xs text-slate-400">
              {edit?.id
                ? 'Changes take effect across sessions immediately.'
                : 'An automated activation link will be sent to the user email.'}
            </span>
            <div className="flex items-center gap-2">
              <Button tone="secondary" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button onClick={save}>
                {edit?.id ? 'Save Changes' : 'Create User'}
              </Button>
            </div>
          </div>
        }
      >
        {edit && (
          <div className="space-y-6">
            {/* Section 1: Basic Identity */}
            <div>
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                  1
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  User Identification & Contact
                </h4>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 bg-slate-50/70 p-4 rounded-xl border border-slate-200/70">
                <Field label="Full Name" required error={errors.name}>
                  <Input
                    placeholder="e.g. Rahul Verma"
                    value={edit.name || ''}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                </Field>

                <Field label="Work Email Address" required error={errors.email}>
                  <Input
                    type="email"
                    placeholder="username@gpms.local"
                    value={edit.email || ''}
                    onChange={(e) => setEdit({ ...edit, email: e.target.value })}
                  />
                </Field>

                <Field label="Phone / Mobile" error={errors.phone} hint="10-digit mobile number">
                  <Input
                    placeholder="e.g. 9876543210"
                    value={edit.phone || ''}
                    onChange={(e) => setEdit({ ...edit, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                  />
                </Field>

                <Field label="Department / Division">
                  <Input
                    placeholder="e.g. IT, Production, Security, Stores"
                    value={edit.department || ''}
                    onChange={(e) => setEdit({ ...edit, department: e.target.value })}
                  />
                </Field>
              </div>
            </div>

            {/* Section 2: Role & System Access */}
            <div>
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">
                  2
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Role Assignment & Access Scope
                </h4>
              </div>

              <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/70 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="System Role" required error={errors.role}>
                    <Select
                      value={edit.role}
                      disabled={edit.id === me.id}
                      onChange={(e) => setEdit({ ...edit, role: e.target.value })}
                      options={Object.entries(ROLE_LABELS).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                    />
                  </Field>

                  {edit.role === 'vendor' && (
                    <Field label="Associated Vendor / Supplier" required error={errors.vendorId}>
                      <Select
                        placeholder="Select vendor"
                        value={edit.vendorId || ''}
                        onChange={(e) => setEdit({ ...edit, vendorId: e.target.value })}
                        options={(vendors.data?.data || []).map((v) => ({
                          value: v.id,
                          label: v.name,
                        }))}
                      />
                    </Field>
                  )}
                </div>

                {edit.id === me.id && (
                  <p className="text-xs text-amber-600 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                    You cannot change your own Super Admin role while logged in.
                  </p>
                )}

                {edit.role === 'security' && (
                  <div className="pt-2 border-t border-slate-200">
                    <label className="block mb-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Authorized Gates (Entry & Movement Control)
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {['Gate 1', 'Gate 2', 'Gate 3'].map((g) => {
                        const checked = (edit.gatePermissions || []).includes(g)
                        return (
                          <label
                            key={g}
                            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-blue-50/80 border-blue-300 text-blue-900 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded accent-blue-600"
                              checked={checked}
                              onChange={(e) => {
                                const perms = edit.gatePermissions || []
                                setEdit({
                                  ...edit,
                                  gatePermissions: e.target.checked
                                    ? [...perms, g]
                                    : perms.filter((p) => p !== g),
                                })
                              }}
                            />
                            <span className="text-xs">{g}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {!edit.id && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs text-blue-900 flex items-center gap-2">
                <span className="text-base">📧</span>
                <span>
                  The user will automatically receive an invitation email containing a secure 1-hour link to set their own password upon creation.
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
