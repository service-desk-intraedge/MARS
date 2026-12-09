import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, RotateCcw, Save, Search, X } from 'lucide-react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { PageHeader, Card, Button, Loading } from '../components/ui.jsx'

const ROLE_BADGE_COLORS = {
  admin: 'bg-purple-100 text-purple-800 border-purple-200',
  approver: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  security: 'bg-amber-100 text-amber-800 border-amber-200',
  store: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  requester: 'bg-slate-100 text-slate-700 border-slate-200',
  user: 'bg-slate-100 text-slate-700 border-slate-200',
  vendor: 'bg-sky-100 text-sky-800 border-sky-200',
}

const sameSet = (a = [], b = []) => {
  if (a.length !== b.length) return false
  const s = new Set(a)
  return b.every((x) => s.has(x))
}

function SearchableDropdown({ value, onChange, options, placeholder = 'Select...', searchPlaceholder = 'Type to search...', ariaLabel }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const wrapRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0)
    } else {
      setQ('')
    }
  }, [open])

  const selected = options.find((o) => o.value === value)
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return options
    return options.filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(term))
  }, [options, q])

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-left text-sm text-slate-800 hover:border-slate-300 focus:bg-white focus:border-brand-500 focus:outline-none"
      >
        <span className="truncate font-medium">{selected ? selected.label : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-200/70 overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50/60">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-brand-500"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">No matches found</div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-brand-50 text-brand-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {opt.sub && <div className="text-[11px] text-slate-400 truncate">{opt.sub}</div>}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-brand-600 shrink-0" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Workflows() {
  const { toast, refreshUser } = useAuth()
  const [screens, setScreens] = useState([])
  const [employees, setEmployees] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [modulesMap, setModulesMap] = useState({})
  const [initialMap, setInitialMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = (preserveId) => {
    setLoading(true)
    api
      .get('/workflows')
      .then((res) => {
        const list = res?.employees || res?.users || []
        setScreens(res?.screens || [])
        setEmployees(list)
        const nextMap = {}
        for (const emp of list) {
          nextMap[emp.id] = [...(emp.modules || [])]
        }
        setModulesMap(nextMap)
        setInitialMap(nextMap)
        const targetId = preserveId && list.some((e) => String(e.id) === String(preserveId))
          ? String(preserveId)
          : list[0]
          ? String(list[0].id)
          : ''
        setSelectedUserId(targetId)
      })
      .catch((e) => toast(e.message || 'Failed to load employees & modules', 'error'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const roleOptions = useMemo(() => {
    const counts = new Map()
    const names = new Map()
    for (const e of employees) {
      if (e.role) {
        counts.set(e.role, (counts.get(e.role) || 0) + 1)
        if (!names.has(e.role)) names.set(e.role, e.roleName || e.role)
      }
    }
    return [
      { value: 'ALL', label: `All User Types (${employees.length})` },
      ...Array.from(names.entries()).map(([code, name]) => ({
        value: code,
        label: `${name} (${counts.get(code) || 0})`,
      })),
    ]
  }, [employees])

  const filteredEmployees = useMemo(() => {
    if (roleFilter === 'ALL') return employees
    return employees.filter((e) => e.role === roleFilter)
  }, [employees, roleFilter])

  const employeeOptions = useMemo(
    () =>
      filteredEmployees.map((emp) => ({
        value: String(emp.id),
        label: `${emp.name} — ${emp.roleName}${emp.department ? ` (${emp.department})` : ''}`,
        sub: emp.email,
      })),
    [filteredEmployees],
  )

  useEffect(() => {
    if (!filteredEmployees.length) return
    if (!filteredEmployees.some((e) => String(e.id) === String(selectedUserId))) {
      setSelectedUserId(String(filteredEmployees[0].id))
    }
  }, [filteredEmployees, selectedUserId])

  const selectedEmp = useMemo(
    () => employees.find((e) => String(e.id) === String(selectedUserId)) || null,
    [employees, selectedUserId],
  )

  const isAdmin = selectedEmp?.role === 'admin'
  const currentModules = selectedEmp ? modulesMap[selectedEmp.id] || [] : []
  const initialModules = selectedEmp ? initialMap[selectedEmp.id] || [] : []
  const isDirty = Boolean(selectedEmp && !isAdmin && !sameSet(currentModules, initialModules))

  const toggleModule = (code) => {
    if (!selectedEmp || isAdmin) return
    setModulesMap((prev) => {
      const cur = prev[selectedEmp.id] || []
      const next = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]
      return { ...prev, [selectedEmp.id]: next }
    })
  }

  const setAllModules = (all) => {
    if (!selectedEmp || isAdmin) return
    setModulesMap((prev) => ({
      ...prev,
      [selectedEmp.id]: all ? screens.map((s) => s.code) : [],
    }))
  }

  const resetUser = async () => {
    if (!selectedEmp || isAdmin) return
    try {
      await api.post(`/workflows/users/${selectedEmp.id}/reset`, {})
      toast(`${selectedEmp.name} reset to ${selectedEmp.roleName} defaults`, 'info')
      load(selectedEmp.id)
      refreshUser().catch(() => {})
    } catch (e) {
      toast(e.message || 'Failed to reset permissions', 'error')
    }
  }

  const savePermissions = async () => {
    if (!selectedEmp || isAdmin || !isDirty) return
    setSaving(true)
    try {
      await api.put('/workflows/modules', {
        updates: [{ userId: selectedEmp.id, modules: currentModules }],
      })
      toast(`Permissions saved for ${selectedEmp.name}`, 'info')
      load(selectedEmp.id)
      refreshUser().catch(() => {})
    } catch (e) {
      toast(e.message || 'Failed to save permissions', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={['Administration', 'Approval Workflow']}
        title="Employee Authorizations"
        subtitle="Select an employee or user type to view their details and configure module access."
      />

      {loading ? (
        <Loading label="Loading employees & permissions…" />
      ) : (
        <Card pad={false}>
          {/* Top Control Bar — clean 2-row header + searchable selectors */}
          <div className="px-5 py-4 border-b border-slate-200 bg-white rounded-t-2xl space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Module Permissions</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure screen and feature access per employee. Changes take effect immediately in their account.
                </p>
              </div>
              <Button icon={Save} onClick={savePermissions} disabled={saving || !isDirty || isAdmin} className="shrink-0 self-start sm:self-auto">
                {saving ? 'Saving...' : 'Save Permissions'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  User Type
                </label>
                <SearchableDropdown
                  value={roleFilter}
                  onChange={setRoleFilter}
                  options={roleOptions}
                  placeholder="All User Types"
                  searchPlaceholder="Search user type..."
                  ariaLabel="Filter by User Type"
                />
              </div>

              <div className="sm:col-span-8">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Employee ({filteredEmployees.length})
                </label>
                <SearchableDropdown
                  value={selectedUserId}
                  onChange={setSelectedUserId}
                  options={employeeOptions}
                  placeholder="Select employee..."
                  searchPlaceholder="Search by name, email, or department..."
                  ariaLabel="Select Employee"
                />
              </div>
            </div>
          </div>

          {/* Selected Employee Details Strip */}
          {selectedEmp && (
            <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                <div>
                  <span className="text-slate-400 mr-1">Employee:</span>
                  <span className="font-semibold text-slate-900">{selectedEmp.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 mr-1.5">User Type:</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded-full border ${
                      ROLE_BADGE_COLORS[selectedEmp.role] || 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {selectedEmp.roleName}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 mr-1">Email:</span>
                  <span className="text-slate-700">{selectedEmp.email}</span>
                </div>
                {selectedEmp.department && (
                  <div>
                    <span className="text-slate-400 mr-1">Department:</span>
                    <span className="font-medium text-slate-700">{selectedEmp.department}</span>
                  </div>
                )}
                {selectedEmp.phone && (
                  <div>
                    <span className="text-slate-400 mr-1">Phone:</span>
                    <span className="text-slate-700">{selectedEmp.phone}</span>
                  </div>
                )}
                {selectedEmp.useCustomPermissions && !isAdmin && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">
                    Custom Access
                  </span>
                )}
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                    Unsaved Changes
                  </span>
                )}
              </div>

              {isAdmin ? (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                  Super Admin — Full Default Access
                </span>
              ) : (
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setAllModules(true)}
                    className="text-brand-600 hover:underline font-medium"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setAllModules(false)}
                    className="text-slate-500 hover:underline font-medium"
                  >
                    Clear All
                  </button>
                  {selectedEmp.useCustomPermissions && (
                    <>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={resetUser}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline font-medium"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset to Role Default
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Mobile List View (< sm) — zero horizontal scroll */}
          {selectedEmp && (
            <div className="sm:hidden divide-y divide-slate-100 rounded-b-2xl">
              {screens.map((s) => {
                const checked = isAdmin || currentModules.includes(s.code)
                return (
                  <div key={s.code} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-900 truncate">{s.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>{s.group || 'General'}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-400">{s.code}</span>
                      </div>
                    </div>
                    <label
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs shrink-0 whitespace-nowrap transition-colors ${
                        isAdmin
                          ? 'border-purple-200 bg-purple-50 text-purple-800 cursor-not-allowed opacity-85'
                          : checked
                          ? 'border-brand-300 bg-brand-50 text-brand-800 font-medium cursor-pointer'
                          : 'border-slate-200 bg-white text-slate-600 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        checked={checked}
                        disabled={isAdmin}
                        onChange={() => toggleModule(s.code)}
                      />
                      <span>{s.code === 'approvals' ? 'approve' : 'access'}</span>
                    </label>
                  </div>
                )
              })}
            </div>
          )}

          {/* Desktop 3-Column Feature / Category / Actions Table (sm+) */}
          {selectedEmp && (
            <div className="hidden sm:block overflow-x-auto rounded-b-2xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-white">
                    <th className="px-5 py-3 w-2/5">Feature</th>
                    <th className="px-5 py-3 w-1/4">Category</th>
                    <th className="px-5 py-3">Authorization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {screens.map((s) => {
                    const checked = isAdmin || currentModules.includes(s.code)
                    return (
                      <tr key={s.code} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3">
                          <span className="font-semibold text-slate-900">{s.name}</span>
                          <span className="ml-2 text-xs text-slate-400 font-mono">{s.code}</span>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">{s.group || 'General'}</td>
                        <td className="px-5 py-3">
                          <label
                            className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-xs transition-colors ${
                              isAdmin
                                ? 'border-purple-200 bg-purple-50 text-purple-800 cursor-not-allowed opacity-85'
                                : checked
                                ? 'border-brand-300 bg-brand-50 text-brand-800 font-medium cursor-pointer'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                              checked={checked}
                              disabled={isAdmin}
                              onChange={() => toggleModule(s.code)}
                            />
                            <span>{s.code === 'approvals' ? 'approve / review' : 'access'}</span>
                          </label>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
