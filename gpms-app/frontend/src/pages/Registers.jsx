import { useState, useEffect } from 'react'
import { ShieldAlert, Save, LogOut, Search, X, Calendar, Filter, User } from 'lucide-react'
import { api, useApi, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Button, Card, Field, Input, PageHeader, Select, Table, Badge } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'

const TIME_OPTIONS = (() => {
  const options = []
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const hh = String(h).padStart(2, '0')
      const mm = String(m).padStart(2, '0')
      const val = `${hh}:${mm}`
      const period = h >= 12 ? 'PM' : 'AM'
      const displayH = h % 12 === 0 ? 12 : h % 12
      const displayHStr = String(displayH).padStart(2, '0')
      options.push({
        value: val,
        label: `${displayHStr}:${mm} ${period} (${val})`,
      })
    }
  }
  return options
})()

function getCurrentTimeSlot() {
  const now = new Date()
  const minutes = now.getMinutes()
  const roundedMinutes = Math.round(minutes / 15) * 15
  const d = new Date(now)
  d.setMinutes(roundedMinutes)
  d.setSeconds(0)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function formatRegisterColLabel(name) {
  if (name === 'driver_signature') return 'Driver Name'
  if (name === 'security_signature') return 'Security Name'
  if (name === 'in_at') return 'In Time'
  if (name === 'out_at') return 'Out Time'
  if (name === 'time_out') return 'Out Time'
  if (name === 'start_at') return 'Start Time'
  if (name === 'end_at') return 'End Time'
  if (name === 'return_at') return 'Return Time'
  if (name === 'test_time') return 'Test Time'
  if (name === 'security_signature_outward') return 'Security Name (Outward)'
  if (name === 'security_signature_inward') return 'Security Name (Inward)'
  if (name === 'security_signature_at_entry') return 'Security Name (Entry)'
  if (name === 'security_signature_at_exit') return 'Security Name (Exit)'
  if (name === 'security_signature_at_issue') return 'Security Name (Issue)'
  if (name === 'security_signature_at_return') return 'Security Name (Return)'
  if (name === 'security_signature_at_initial_movement') return 'Security Name (Initial Movement)'
  if (name === 'security_name_at_receipt') return 'Security Name (Receipt)'
  if (name === 'security_name_at_handover') return 'Security Name (Handover)'
  if (name === 'security_name_at_entry') return 'Security Name (Entry)'
  if (name === 'security_name_at_exit') return 'Security Name (Exit)'
  if (name === 'security_name_at_issue') return 'Security Name (Issue)'
  if (name === 'security_name_at_return') return 'Security Name (Return)'
  if (name === 'driver_in_signature') return 'Driver In (Name)'
  if (name === 'driver_out_signature') return 'Driver Out (Name)'
  return name.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())
}

function isSecurityField(name) {
  return name === 'security_signature' || name.startsWith('security_signature_') || name.startsWith('security_name_')
}

function isTimeField(col) {
  const name = col.name.toLowerCase()
  return (
    name === 'in_at' ||
    name === 'out_at' ||
    name === 'time_out' ||
    name === 'test_time' ||
    name === 'start_at' ||
    name === 'end_at' ||
    name === 'return_at' ||
    name.endsWith('_time') ||
    col.type === 'time'
  )
}

function shouldOmitFormField(name) {
  return (
    name === 'remarks' ||
    name === 'photo' ||
    name === 'in_signature' ||
    name === 'out_signature'
  )
}

export default function Registers() {
  const { can, toast, activeGate, user } = useAuth()
  const isAdmin = user?.role === 'admin'
  
  const metaReq = useApi('/registers/meta')
  const usersReq = useApi(isAdmin ? '/users' : null)
  const [gate, setGate] = useState(activeGate || 'Gate 1')
  const [entryGate, setEntryGate] = useState(activeGate || 'Gate 1')
  const [subcategory, setSubcategory] = useState('')
  const [f, setF] = useState({})
  const [busy, setBusy] = useState(false)
  const [previewPhoto, setPreviewPhoto] = useState(null)

  // Filters state
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [gateFilter, setGateFilter] = useState('All Gates')
  const [createdByFilter, setCreatedByFilter] = useState('All Users')

  const META = metaReq.data?.registers || []
  const SCHEMA = metaReq.data?.schema || {}

  useEffect(() => {
    if (activeGate) {
      setGate(activeGate)
      setEntryGate(activeGate)
    }
  }, [activeGate])

  const availableSubcategories = gate === 'All Gates'
    ? [...new Set(META.map((r) => r.subcategory))]
    : META.filter((r) => r.gate === gate).map((r) => r.subcategory)

  useEffect(() => {
    if (availableSubcategories.length > 0 && !availableSubcategories.includes(subcategory)) {
      setSubcategory(availableSubcategories[0])
    }
  }, [gate, META, subcategory, availableSubcategories])

  if (!can('gate_registers')) {
    return (
      <div className="flex h-[80vh] flex-col items-center justify-center text-center">
        <ShieldAlert className="mb-4 text-rose-500" size={64} />
        <h1 className="text-2xl font-bold text-slate-900">Unauthorized Access</h1>
        <p className="mt-2 text-slate-500">You do not have permission to view or manage gate registers.</p>
        <p className="mt-1 text-sm text-slate-400">Please contact the Super Admin if you need access.</p>
      </div>
    )
  }

  const selected = META.find((r) => (gate === 'All Gates' ? true : r.gate === gate) && r.subcategory === subcategory) || META[0]
  const activeCategory = selected ? selected.category : ''
  const activeSubcategory = selected ? selected.subcategory : ''
  const tableSchema = selected ? SCHEMA[selected.table] : []
  const hasOutAtColumn = tableSchema?.some((c) => c.name === 'out_at')

  const recordsQuery = qs({
    gate: gate === 'All Gates' ? '' : gate,
    category: activeCategory,
    subcategory: activeSubcategory,
    from: dateFrom || undefined,
    to: dateTo || undefined,
    createdBy: createdByFilter !== 'All Users' && createdByFilter !== 'All' ? createdByFilter : undefined,
  })

  const records = useApi(selected ? `/registers${recordsQuery}` : null)

  const submitForm = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const targetGate = gate === 'All Gates' ? entryGate : gate
      const payload = { gate: targetGate, category: activeCategory, subcategory: activeSubcategory, ...f }
      // Auto-capture security name from logged-in personnel if field exists in schema
      for (const col of tableSchema || []) {
        if (isSecurityField(col.name) && !payload[col.name]) {
          payload[col.name] = user?.name || 'Security'
        }
      }
      await api.post('/registers', payload)
      toast('Entry recorded successfully')
      setF({})
      records.reload()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const checkout = async (id) => {
    try {
      await api.post(`/registers/${id}/checkout`, { subcategory: activeSubcategory })
      toast('Exit recorded')
      records.reload()
    } catch (err) { toast(err.message, 'error') }
  }

  // Filter handlers
  const setQuickDate = (type) => {
    const today = new Date()
    const fmt = (d) => {
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${year}-${month}-${day}`
    }
    if (type === 'today') {
      const t = fmt(today)
      setDateFrom(t)
      setDateTo(t)
    } else if (type === '7days') {
      const past = new Date()
      past.setDate(today.getDate() - 7)
      setDateFrom(fmt(past))
      setDateTo(fmt(today))
    } else if (type === 'month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1)
      setDateFrom(fmt(start))
      setDateTo(fmt(today))
    } else {
      setDateFrom('')
      setDateTo('')
    }
  }

  const clearFilters = () => {
    setSearchQuery('')
    setDateFrom('')
    setDateTo('')
    setStatusFilter('All')
    setGateFilter('All Gates')
    setCreatedByFilter('All Users')
  }

  const allRows = records.data?.data || []

  // Dynamic list of recording personnel / creators
  const creatorOptions = [
    'All Users',
    ...new Set(
      [
        ...(usersReq.data?.data || []).map((u) => u.name),
        ...allRows.map((r) => r.recorded_by_name),
      ].filter(Boolean)
    ),
  ].sort((a, b) => (a === 'All Users' ? -1 : b === 'All Users' ? 1 : a.localeCompare(b)))

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    dateFrom ||
    dateTo ||
    statusFilter !== 'All' ||
    (gate === 'All Gates' && gateFilter !== 'All Gates') ||
    (createdByFilter !== 'All' && createdByFilter !== 'All Users')
  )

  // Multi-column search and local filter evaluation
  const filteredRecords = allRows.filter((r) => {
    // 1. Search Query across all columns of the register record
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      const match = Object.entries(r).some(([key, val]) => {
        if (val === null || val === undefined) return false
        if (key === 'photo') return false
        return String(val).toLowerCase().includes(q)
      })
      if (!match) return false
    }

    // 2. Created By filter
    if (createdByFilter && createdByFilter !== 'All' && createdByFilter !== 'All Users') {
      if (r.recorded_by_name !== createdByFilter) return false
    }

    // 3. Date filtering
    const dateVal = r.created_at || r.event_at || r.in_at || r.register_date
    if (dateVal) {
      const recordTime = new Date(dateVal).getTime()
      if (dateFrom) {
        const fromTime = new Date(dateFrom).setHours(0, 0, 0, 0)
        if (recordTime < fromTime) return false
      }
      if (dateTo) {
        const toTime = new Date(dateTo).setHours(23, 59, 59, 999)
        if (recordTime > toTime) return false
      }
    }

    // 4. Status filter (Inside vs Exited)
    if (statusFilter === 'Inside' && r.out_at !== null && r.out_at !== undefined) {
      return false
    }
    if (statusFilter === 'Exited' && (r.out_at === null || r.out_at === undefined)) {
      return false
    }

    // 5. Gate sub-filter when viewing All Gates
    if (gate === 'All Gates' && gateFilter && gateFilter !== 'All Gates') {
      if (r.gate !== gateFilter) return false
    }

    return true
  })

  if (metaReq.loading) return <div className="p-8 text-center text-slate-500">Loading Configuration...</div>

  // Generate dynamic table columns based on schema + hardcoded ones
  const dynamicColumns = [
    { key: 'created_at', label: 'Date/Time', render: (r) => new Date(r.created_at || r.event_at || r.in_at || r.register_date).toLocaleString() },
    ...(isAdmin || gate === 'All Gates' ? [{
      key: 'gate',
      label: 'Gate',
      render: (r) => <Badge tone="info">{r.gate || gate}</Badge>
    }] : []),
    {
      key: 'photo',
      label: 'Photo',
      render: (r) =>
        r.photo ? (
          <button
            type="button"
            onClick={() => setPreviewPhoto({ src: r.photo, title: `Register Entry Photo (${r.gate || gate} - ${activeSubcategory})` })}
            className="group relative h-9 w-9 overflow-hidden rounded-lg border border-slate-200 shadow-xs hover:ring-2 hover:ring-brand-500"
          >
            <img src={r.photo} alt="Register photo" className="h-full w-full object-cover" />
          </button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    ...(tableSchema || [])
      .filter(
        (c) =>
          c.name !== 'remarks' &&
          c.name !== 'photo' &&
          c.name !== 'in_signature' &&
          c.name !== 'out_signature' &&
          c.name !== 'out_at'
      )
      .slice(0, 5)
      .map((c) => ({
        key: c.name,
        label: formatRegisterColLabel(c.name),
        render: isTimeField(c)
          ? (r) => {
              const val = r[c.name]
              if (!val) return '—'
              const d = new Date(val)
              return !isNaN(d.getTime())
                ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : val
            }
          : undefined,
      })),
    // Show who created the record for each register and gate (for admin user)
    ...(isAdmin ? [{
      key: 'recorded_by_name',
      label: 'Created By',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            {r.recorded_by_name || 'System / Auto'}
          </span>
          {r.recorded_by_email && (
            <span className="text-[11px] text-slate-400">{r.recorded_by_email}</span>
          )}
        </div>
      )
    }] : []),
    ...(hasOutAtColumn ? [{
      key: 'out_at',
      label: 'Out Time',
      render: (r) => r.out_at === undefined ? '' : (r.out_at ? new Date(r.out_at).toLocaleString() : <Badge tone="amber">Inside</Badge>)
    }] : []),
    ...(hasOutAtColumn ? [{
      key: 'action',
      label: '',
      render: (r) => r.out_at === null && <Button size="sm" tone="secondary" icon={LogOut} onClick={() => checkout(r.id)}>Exit</Button>
    }] : []),
  ]

  return (
    <>
      <PageHeader
        crumbs={['Security', 'Registers']}
        title={`${gate} Registers`}
        subtitle="Manage and log gate register books assigned to this security post."
      />

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Register Selector & Active Summary */}
        <div className="space-y-4 lg:col-span-4 min-w-0">
          <Card title="Select Gate & Register">
            <div className="space-y-3.5">
              <Field label="Gate Location">
                <Select
                  value={gate}
                  disabled={user.role === 'security' && (user.gatePermissions?.length || 0) <= 1}
                  onChange={(e) => {
                    setGate(e.target.value)
                    if (e.target.value !== 'All Gates') setEntryGate(e.target.value)
                  }}
                  options={isAdmin ? ['All Gates', 'Gate 1', 'Gate 2', 'Gate 3'] : (user.gatePermissions || ['Gate 1', 'Gate 2', 'Gate 3'])}
                />
              </Field>
              <Field label="Register (Subcategory)">
                <Select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  options={availableSubcategories}
                />
              </Field>
            </div>

            <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Logged in Personnel:</span>
              <span className="font-semibold text-slate-800">{user?.name}</span>
            </div>
          </Card>

          {/* Quick Counter Card */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Entries</span>
              <div className="mt-1.5 text-2xl font-bold text-slate-900">{allRows.length}</div>
              <div className="text-[10px] text-slate-400 truncate">{activeSubcategory}</div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">Matching</span>
              <div className="mt-1.5 text-2xl font-bold text-brand-700">{filteredRecords.length}</div>
              <div className="text-[10px] text-slate-400">Under filters</div>
            </div>
          </div>
        </div>

        {/* Right Column: New Entry Form */}
        <div className="lg:col-span-8 min-w-0">
          <Card 
            title={
              <div className="flex items-center gap-2">
                <span>New Entry: {activeSubcategory}</span>
                <Badge tone="info">{gate === 'All Gates' ? entryGate : gate}</Badge>
              </div>
            }
          >
            <form onSubmit={submitForm} className="space-y-4">
              {gate === 'All Gates' && (
                <Field label="Gate for New Entry" required hint="Choose gate to assign this record to">
                  <Select
                    value={entryGate}
                    onChange={(e) => setEntryGate(e.target.value)}
                    options={['Gate 1', 'Gate 2', 'Gate 3']}
                  />
                </Field>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                {(tableSchema || []).map(col => {
                  if (shouldOmitFormField(col.name)) return null;

                  const label = formatRegisterColLabel(col.name)
                  const type = ['int', 'numeric'].includes(col.type) ? 'number' : (col.type === 'date' ? 'date' : (col.type === 'time' ? 'time' : 'text'))

                  if (isSecurityField(col.name)) {
                    const securityVal = f[col.name] !== undefined ? f[col.name] : (user?.name || '')
                    return (
                      <Field
                        key={col.name}
                        label={label}
                        hint={`Captured from logged-in personnel (${user?.name || 'User'})`}
                      >
                        <Input
                          type="text"
                          value={securityVal}
                          readOnly
                          className="bg-slate-50 font-medium text-slate-800 cursor-not-allowed border-slate-200"
                        />
                      </Field>
                    )
                  }

                  if (isTimeField(col)) {
                    return (
                      <Field key={col.name} label={label}>
                        <div className="flex gap-2 items-center">
                          <div className="flex-1 min-w-0">
                            <Select
                              placeholder="Select time..."
                              options={TIME_OPTIONS}
                              value={f[col.name] || ''}
                              onChange={(e) => setF({ ...f, [col.name]: e.target.value })}
                            />
                          </div>
                          <Button
                            type="button"
                            tone="secondary"
                            size="sm"
                            className="px-3 shrink-0"
                            onClick={() => setF({ ...f, [col.name]: getCurrentTimeSlot() })}
                            title="Set to current time"
                          >
                            Now
                          </Button>
                        </div>
                      </Field>
                    )
                  }

                  return (
                    <Field key={col.name} label={label}>
                      <Input
                        type={type}
                        placeholder={col.name === 'driver_signature' ? 'Enter driver full name...' : `Enter ${label.toLowerCase()}...`}
                        value={f[col.name] || ''}
                        onChange={(e) => setF({ ...f, [col.name]: e.target.value })}
                      />
                    </Field>
                  )
                })}
              </div>

              {tableSchema?.find(c => c.name === 'remarks') && (
                <Field label="Remarks">
                  <Input 
                    value={f.remarks || ''} 
                    onChange={(e) => setF({ ...f, remarks: e.target.value })} 
                    placeholder="Optional security notes or observations..."
                  />
                </Field>
              )}

              <div className="border-t border-slate-100 pt-3">
                <CameraCapture
                  label="Physical Register Verification Photo / Person Snapshot"
                  value={f.photo || ''}
                  onChange={(val) => setF({ ...f, photo: val })}
                />
              </div>

              <div className="flex items-center justify-end pt-2">
                <Button type="submit" icon={Save} disabled={busy} className="w-full sm:w-auto">
                  {busy ? 'Recording...' : 'Save Record'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      <Card
        title={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-base font-semibold text-slate-900">
                Recent Records: {activeSubcategory} ({gate})
              </span>
              <span className="ml-2.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {filteredRecords.length} of {allRows.length} records
              </span>
            </div>
            {hasActiveFilters && (
              <Button
                type="button"
                tone="secondary"
                size="sm"
                icon={X}
                onClick={clearFilters}
              >
                Clear Filters
              </Button>
            )}
          </div>
        }
        pad={false}
      >
        {/* Filter Controls Bar */}
        <div className="border-b border-slate-100 bg-slate-50/50 p-4">
          <div className={`grid gap-3 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
            {/* Global Search across all columns */}
            <div className="sm:col-span-2">
              <Field label="Search All Columns" hint="Searches names, serial #, vehicle, party, etc.">
                <div className="relative">
                  <Input
                    placeholder="Type to search any column..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                  <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                </div>
              </Field>
            </div>

            {/* Created By Filter (Super Admin / Admin) */}
            {isAdmin && (
              <div>
                <Field label="Created By" hint="Filter by recording personnel">
                  <Select
                    value={createdByFilter}
                    onChange={(e) => setCreatedByFilter(e.target.value)}
                    options={creatorOptions}
                  />
                </Field>
              </div>
            )}

            {/* From Date */}
            <div>
              <Field label="From Date">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </Field>
            </div>

            {/* To Date */}
            <div>
              <Field label="To Date">
                <Input
                  type="date"
                  value={dateTo}
                  min={dateFrom}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </Field>
            </div>
          </div>

          {/* Quick Presets & Status Filters */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-500 mr-1 flex items-center gap-1">
                <Calendar size={13} /> Date Presets:
              </span>
              <button
                type="button"
                onClick={() => setQuickDate('all')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${!dateFrom && !dateTo ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'}`}
              >
                All Time
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('today')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${dateFrom && dateFrom === dateTo ? 'bg-brand-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'}`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('7days')}
                className="rounded-lg px-2.5 py-1 font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setQuickDate('month')}
                className="rounded-lg px-2.5 py-1 font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
              >
                This Month
              </button>
            </div>

            {/* Normal Filters (Status & Gate) */}
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && createdByFilter !== 'All Users' && createdByFilter !== 'All' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                  <User size={12} />
                  <span>By: {createdByFilter}</span>
                  <button
                    type="button"
                    onClick={() => setCreatedByFilter('All Users')}
                    className="hover:text-brand-900"
                    title="Remove user filter"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              {hasOutAtColumn && (
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-500">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 shadow-xs focus:border-brand-500 focus:outline-none"
                  >
                    <option value="All">All Status</option>
                    <option value="Inside">Inside</option>
                    <option value="Exited">Exited</option>
                  </select>
                </div>
              )}

              {gate === 'All Gates' && (
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-500">Gate:</span>
                  <select
                    value={gateFilter}
                    onChange={(e) => setGateFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 shadow-xs focus:border-brand-500 focus:outline-none"
                  >
                    <option value="All Gates">All Gates</option>
                    <option value="Gate 1">Gate 1</option>
                    <option value="Gate 2">Gate 2</option>
                    <option value="Gate 3">Gate 3</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <Table
            rows={filteredRecords}
            empty={
              hasActiveFilters
                ? 'No records match the current filter criteria'
                : 'No records found for this register'
            }
            columns={dynamicColumns}
          />
        </div>
      </Card>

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
