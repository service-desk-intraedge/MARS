import { useState, useEffect } from 'react'
import { ShieldAlert, Save, LogOut, Search, X, Calendar, Filter, User, Plus, Trash2, CheckCircle2, AlertCircle, Check, XCircle, FileText } from 'lucide-react'
import { api, useApi, qs } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Button, Card, Field, Input, PageHeader, Select, Table, Badge, Modal } from '../components/ui.jsx'
import { CameraCapture, ImagePreviewModal } from '../components/CameraCapture.jsx'
import { formatVehicleNumber, isValidVehicleNumber } from './PassForm.jsx'

const DEFAULT_VEHICLE_CRITERIA = [
  { key: 'A', criterion: 'A. Trainings', weight: 20, response: true, remarks: '' },
  { key: 'B', criterion: 'B. Licenses & Legal Documentation', weight: 40, response: true, remarks: '' },
  { key: 'C', criterion: 'C. Quality of Service / Right First Time Service', weight: 20, response: true, remarks: '' },
  { key: 'D', criterion: 'D. On time', weight: 20, response: true, remarks: '' },
]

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
    name === 'assessed_at' ||
    name.endsWith('_time') ||
    col.type === 'time'
  )
}

function shouldOmitFormField(name, schema) {
  if (
    name === 'remarks' ||
    name === 'photo' ||
    name === 'in_signature' ||
    name === 'out_signature'
  ) {
    return true
  }
  // Omit redundant signature fields from manual form entry
  const redundantSignatures = [
    'trainer_signature',
    'trainee_signature',
    'received_by_signature',
    'signature',
    'tools_brought_by_signature',
    'tools_taken_by_signature',
    'taken_signature',
    'deposit_signature',
    'associate_signature_at_issue',
    'associate_signature_at_return',
    'supervisor_signature',
    'receiver_signature',
    'security_signature_at_issue',
    'security_signature_at_return',
    'security_signature_at_entry',
    'security_signature_at_exit',
  ]
  if (redundantSignatures.includes(name)) {
    return true
  }
  // For Vendor Returnable Tools Slips, exit details are verified during exit/checkout modal, so omit from initial entry form
  const isVendorToolsSlip = schema?.some(c => c.name === 'slip_number') && schema?.some(c => c.name === 'tools_brought_by_name')
  if (isVendorToolsSlip) {
    if (
      name === 'tools_taken_by_name' ||
      name === 'tools_taken_by_date' ||
      name === 'security_name_at_exit' ||
      name === 'security_date_at_exit'
    ) {
      return true
    }
  }

  // When a table has both driver_name and driver_signature, omit driver_signature
  if (
    (name === 'driver_signature' || name === 'driver_in_signature' || name === 'driver_out_signature') &&
    schema?.some(c => c.name === 'driver_name')
  ) {
    return true
  }
  return false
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

  // Tools list for Vendor Returnable Tools Slips
  const [toolsList, setToolsList] = useState([
    { description_of_tools: '', quantity: '', remarks: '' },
    { description_of_tools: '', quantity: '', remarks: '' },
    { description_of_tools: '', quantity: '', remarks: '' }
  ])

  // Exit verification modal state for Vendor Returnable Tools Slips
  const [exitModalSlip, setExitModalSlip] = useState(null)
  const [exitVerificationData, setExitVerificationData] = useState({
    tools_taken_by_name: '',
    tools_taken_by_date: new Date().toISOString().slice(0, 10),
    security_name_at_exit: user?.name || 'Security',
    security_date_at_exit: new Date().toISOString().slice(0, 10),
    items: []
  })

  // Vehicle Condition Assessment Criteria state
  const [vehicleCriteria, setVehicleCriteria] = useState(DEFAULT_VEHICLE_CRITERIA)
  const [detailModalForm, setDetailModalForm] = useState(null)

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
      // Auto-mirror companion name fields into signature fields for complete audit records
      if (payload.driver_name) {
        if (!payload.driver_signature) payload.driver_signature = payload.driver_name
        if (!payload.driver_in_signature) payload.driver_in_signature = payload.driver_name
        if (!payload.driver_out_signature) payload.driver_out_signature = payload.driver_name
      }
      if (payload.received_by_name) {
        if (!payload.received_by_signature) payload.received_by_signature = payload.received_by_name
        if (!payload.signature) payload.signature = payload.received_by_name
      }
      if (payload.training_conducted_by && !payload.trainer_signature) {
        payload.trainer_signature = payload.training_conducted_by
      }
      if (payload.trainee_name && !payload.trainee_signature) {
        payload.trainee_signature = payload.trainee_name
      }
      if (payload.tools_brought_by_name && !payload.tools_brought_by_signature) {
        payload.tools_brought_by_signature = payload.tools_brought_by_name
      }
      if (payload.tools_taken_by_name && !payload.tools_taken_by_signature) {
        payload.tools_taken_by_signature = payload.tools_taken_by_name
      }
      if (payload.taken_by_name && !payload.taken_signature) {
        payload.taken_signature = payload.taken_by_name
      }
      if (payload.deposit_by_name && !payload.deposit_signature) {
        payload.deposit_signature = payload.deposit_by_name
      }
      if (payload.associate_name_at_issue && !payload.associate_signature_at_issue) {
        payload.associate_signature_at_issue = payload.associate_name_at_issue
      }
      if (payload.associate_name_at_return && !payload.associate_signature_at_return) {
        payload.associate_signature_at_return = payload.associate_name_at_return
      }
      if (payload.test_conducted_by_name && !payload.supervisor_signature) {
        payload.supervisor_signature = payload.test_conducted_by_name
      }
      if (payload.sample_receiver_name && !payload.receiver_signature) {
        payload.receiver_signature = payload.sample_receiver_name
      }
      if (payload.party_name && !payload.receiver_signature) {
        payload.receiver_signature = payload.party_name
      }
      if (payload.security_name_at_issue && !payload.security_signature_at_issue) {
        payload.security_signature_at_issue = payload.security_name_at_issue
      }
      if (payload.security_name_at_return && !payload.security_signature_at_return) {
        payload.security_signature_at_return = payload.security_name_at_return
      }
      if (payload.security_name_at_entry && !payload.security_signature_at_entry) {
        payload.security_signature_at_entry = payload.security_name_at_entry
      }
      if (payload.security_name_at_exit && !payload.security_signature_at_exit) {
        payload.security_signature_at_exit = payload.security_name_at_exit
      }
      // Auto-capture security name from logged-in personnel if field exists in schema
      for (const col of tableSchema || []) {
        if (isSecurityField(col.name) && !payload[col.name]) {
          payload[col.name] = user?.name || 'Security'
        }
      }
      // Validate vehicle and mobile number fields if present
      for (const col of tableSchema || []) {
        if (col.name === 'vehicle_number' || col.name.includes('vehicle_number') || col.name === 'vehicle_no') {
          const vehVal = (payload[col.name] || '').trim()
          if (vehVal && !isValidVehicleNumber(vehVal)) {
            toast(`Invalid vehicle number format for ${formatRegisterColLabel(col.name)}. Please enter a valid registration (e.g. TS-12-AB-3345)`, 'error')
            setBusy(false)
            return
          }
          if (vehVal) {
            payload[col.name] = formatVehicleNumber(vehVal)
          }
        }
        if (col.name === 'mobile_number' || col.name === 'contact_number' || col.name.includes('mobile') || col.name.includes('contact_no')) {
          const mobVal = (payload[col.name] || '').trim()
          if (mobVal && !/^\d{10}$/.test(mobVal)) {
            toast(`Invalid mobile number for ${formatRegisterColLabel(col.name)}. Please enter exactly 10 digits`, 'error')
            setBusy(false)
            return
          }
        }
      }

      // If this is Vendor Returnable Tools Slips, attach the items list
      if (activeSubcategory === 'Vendor Returnable Tools Slips') {
        const validItems = toolsList.filter(
          (t) => (t.description_of_tools && t.description_of_tools.trim()) || t.quantity
        )
        if (validItems.length === 0) {
          toast('Please add at least one tool to the list', 'error')
          setBusy(false)
          return
        }
        payload.items = validItems
      }

      // If this is Vehicle Condition Forms, attach the evaluated criteria
      if (activeSubcategory === 'Vehicle Condition Forms') {
        payload.criteria = vehicleCriteria
      }

      await api.post('/registers', payload)
      toast('Entry recorded successfully')
      setF({})
      setToolsList([
        { description_of_tools: '', quantity: '', remarks: '' },
        { description_of_tools: '', quantity: '', remarks: '' },
        { description_of_tools: '', quantity: '', remarks: '' }
      ])
      setVehicleCriteria(DEFAULT_VEHICLE_CRITERIA)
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

  const openExitVerificationModal = (slip) => {
    const today = new Date().toISOString().slice(0, 10)
    setExitModalSlip(slip)
    setExitVerificationData({
      tools_taken_by_name: slip.tools_taken_by_name || slip.tools_brought_by_name || '',
      tools_taken_by_date: slip.tools_taken_by_date ? slip.tools_taken_by_date.slice(0, 10) : today,
      security_name_at_exit: slip.security_name_at_exit || user?.name || 'Security',
      security_date_at_exit: slip.security_date_at_exit ? slip.security_date_at_exit.slice(0, 10) : today,
      items: (slip.items || []).map((it) => ({
        id: it.id,
        line_serial_number: it.line_serial_number,
        description_of_tools: it.description_of_tools,
        quantity: it.quantity,
        quantity_taken_out: it.quantity_taken_out != null ? it.quantity_taken_out : it.quantity,
        remarks: it.remarks || ''
      }))
    })
  }

  const submitExitVerification = async (e) => {
    e.preventDefault()
    if (!exitModalSlip) return
    setBusy(true)
    try {
      await api.post(`/registers/${exitModalSlip.id}/checkout`, {
        subcategory: exitModalSlip.subcategory || 'Vendor Returnable Tools Slips',
        ...exitVerificationData
      })
      toast('Exit verification recorded successfully')
      setExitModalSlip(null)
      records.reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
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
          !shouldOmitFormField(c.name, tableSchema) &&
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
    ...(activeSubcategory === 'Vendor Returnable Tools Slips' ? [
      {
        key: 'tools_items_summary',
        label: 'Tools Brought / Taken',
        render: (r) => {
          const items = r.items || []
          if (items.length === 0) return <span className="text-xs text-slate-400">No items</span>
          const totalIn = items.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0), 0)
          const totalOut = items.reduce((sum, it) => sum + (it.quantity_taken_out != null ? parseFloat(it.quantity_taken_out) : 0), 0)
          const isVerified = Boolean(r.tools_taken_by_name || r.security_name_at_exit)
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              <span className="font-semibold text-slate-800">
                {items.length} item{items.length > 1 ? 's' : ''} ({totalIn} units in)
              </span>
              {isVerified ? (
                <span className={`text-[11px] font-medium flex items-center gap-1 ${totalOut === totalIn ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {totalOut === totalIn ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                  <span>{totalOut} units out ({totalOut === totalIn ? 'Matched' : `${totalOut < totalIn ? 'Short ' + (totalIn - totalOut) : 'Excess ' + (totalOut - totalIn)}`})</span>
                </span>
              ) : (
                <span className="text-[11px] text-amber-600 font-medium">Pending Exit Verification</span>
              )}
            </div>
          )
        }
      },
      {
        key: 'tools_action',
        label: 'Exit Verification',
        render: (r) => {
          const isVerified = Boolean(r.tools_taken_by_name || r.security_name_at_exit)
          return (
            <Button
              size="sm"
              tone={isVerified ? 'secondary' : 'primary'}
              icon={isVerified ? CheckCircle2 : LogOut}
              onClick={() => openExitVerificationModal(r)}
            >
              {isVerified ? 'View / Edit Exit' : 'Verify Exit'}
            </Button>
          )
        }
      }
    ] : []),
    ...(activeSubcategory === 'Vehicle Condition Forms' ? [
      {
        key: 'condition_score',
        label: 'Evaluation Score',
        render: (r) => {
          const responses = r.responses || []
          if (responses.length === 0) return <span className="text-xs text-slate-400">No score</span>
          const score = responses.reduce((sum, crit) => crit.response ? sum + (Number(crit.weight) || 0) : sum, 0)
          const maxScore = responses.reduce((sum, crit) => sum + (Number(crit.weight) || 0), 0) || 100
          const pass = score >= 80
          return (
            <div className="flex items-center gap-2">
              <Badge tone={pass ? 'success' : 'rose'}>
                {score} / {maxScore} pts
              </Badge>
              <span className={`text-xs font-semibold ${pass ? 'text-emerald-700' : 'text-rose-600'}`}>
                {pass ? 'Pass' : 'Requires Attention'}
              </span>
            </div>
          )
        }
      },
      {
        key: 'condition_details_action',
        label: 'Criteria Breakdown',
        render: (r) => {
          const count = (r.responses || []).length
          return (
            <Button
              size="sm"
              tone="secondary"
              icon={FileText}
              onClick={() => setDetailModalForm(r)}
            >
              View Sheet ({count} items)
            </Button>
          )
        }
      }
    ] : []),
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
                  if (shouldOmitFormField(col.name, tableSchema)) return null;

                  const label = formatRegisterColLabel(col.name)
                  const type = ['int', 'numeric'].includes(col.type) ? 'number' : (col.type === 'date' ? 'date' : (col.type === 'time' ? 'time' : 'text'))

                  if (isSecurityField(col.name)) {
                    const securityVal = f[col.name] !== undefined ? f[col.name] : ''
                    return (
                      <Field
                        key={col.name}
                        label={label}
                        hint={`Defaults to logged-in user (${user?.name || 'User'}) or type any name`}
                      >
                        <Input
                          type="text"
                          placeholder={user?.name || 'Enter security name...'}
                          value={securityVal}
                          onChange={(e) => setF({ ...f, [col.name]: e.target.value })}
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

                  const isVehicleField = col.name === 'vehicle_number' || col.name.includes('vehicle_number') || col.name === 'vehicle_no'
                  const isMobileField = col.name === 'mobile_number' || col.name === 'contact_number' || col.name.includes('mobile') || col.name.includes('contact_no')
                  return (
                    <Field key={col.name} label={label} hint={isMobileField ? '10-digit mobile number' : undefined}>
                      <Input
                        type={type}
                        placeholder={col.name === 'driver_signature' ? 'Enter driver full name...' : (isMobileField ? 'e.g. 9876543210' : `Enter ${label.toLowerCase()}...`)}
                        value={f[col.name] || ''}
                        onChange={(e) => {
                          if (isMobileField) {
                            setF({ ...f, [col.name]: e.target.value.replace(/\D/g, '').slice(0, 10) })
                          } else if (isVehicleField) {
                            setF({ ...f, [col.name]: e.target.value.toUpperCase() })
                          } else {
                            setF({ ...f, [col.name]: e.target.value })
                          }
                        }}
                        onBlur={(e) => {
                          if (isVehicleField) {
                            setF({ ...f, [col.name]: formatVehicleNumber(e.target.value) })
                          }
                        }}
                      />
                    </Field>
                  )
                })}
              </div>

              {/* Dedicated Tools List Table for Vendor Returnable Tools Slips */}
              {activeSubcategory === 'Vendor Returnable Tools Slips' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Description of Tools List (Slip Items)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Enter list of returnable tools brought in by vendor (Sl. No., Description, Qty, Remarks)
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      tone="secondary"
                      icon={Plus}
                      onClick={() =>
                        setToolsList([
                          ...toolsList,
                          { description_of_tools: '', quantity: '', remarks: '' }
                        ])
                      }
                    >
                      Add Row
                    </Button>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100/70 font-semibold text-slate-600">
                          <th className="px-3 py-2 w-12 text-center">Sl. No.</th>
                          <th className="px-3 py-2">Description of Tools</th>
                          <th className="px-3 py-2 w-28 text-right">Qty</th>
                          <th className="px-3 py-2">Remarks</th>
                          <th className="px-2 py-2 w-10 text-center"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {toolsList.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="px-3 py-2 text-center font-mono text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                placeholder="e.g. Drilling Machine / Tool Kit..."
                                value={item.description_of_tools}
                                onChange={(e) => {
                                  const updated = [...toolsList]
                                  updated[idx].description_of_tools = e.target.value
                                  setToolsList(updated)
                                }}
                                className="w-full rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                min="0"
                                placeholder="Qty"
                                value={item.quantity}
                                onChange={(e) => {
                                  const updated = [...toolsList]
                                  updated[idx].quantity = e.target.value
                                  setToolsList(updated)
                                }}
                                className="w-full rounded-md border border-slate-200 px-2.5 py-1 text-xs text-right font-medium focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                placeholder="Optional condition or remarks..."
                                value={item.remarks}
                                onChange={(e) => {
                                  const updated = [...toolsList]
                                  updated[idx].remarks = e.target.value
                                  setToolsList(updated)
                                }}
                                className="w-full rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              {toolsList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setToolsList(toolsList.filter((_, i) => i !== idx))
                                  }
                                  className="text-slate-400 hover:text-rose-600 p-1 transition"
                                  title="Remove row"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Dedicated Vehicle Condition Evaluation Checklist Table */}
              {activeSubcategory === 'Vehicle Condition Forms' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Vehicle Condition Evaluation Checklist
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Evaluate the 4 key audit criteria: Trainings (20), License & Legal (40), Quality of Service (20), On-Time (20)
                      </p>
                    </div>
                    {(() => {
                      const totalScore = vehicleCriteria.reduce((sum, c) => c.response ? sum + c.weight : sum, 0)
                      const pass = totalScore >= 80
                      return (
                        <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 border border-slate-200 shadow-2xs">
                          <span className="text-[11px] font-medium text-slate-500">Total Score:</span>
                          <span className={`text-sm font-bold ${pass ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {totalScore} / 100
                          </span>
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${pass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                            {pass ? 'Pass' : 'Requires Attention'}
                          </span>
                        </div>
                      )
                    })()}
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-100/70 font-semibold text-slate-700">
                          <th className="px-3.5 py-2.5 w-1/2">Criteria</th>
                          <th className="px-3 py-2.5 w-24 text-center">Yes (✔)</th>
                          <th className="px-3 py-2.5 w-24 text-center">No (✘)</th>
                          <th className="px-3.5 py-2.5">Remarks, if any</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {vehicleCriteria.map((item, idx) => (
                          <tr key={item.key} className="hover:bg-slate-50/50">
                            <td className="px-3.5 py-2.5">
                              <div className="font-semibold text-slate-900">{item.criterion}</div>
                              <div className="text-[11px] text-slate-400">Weight: {item.weight} pts</div>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <label className="inline-flex cursor-pointer items-center justify-center">
                                <input
                                  type="radio"
                                  name={`crit_${item.key}`}
                                  checked={item.response === true}
                                  onChange={() => {
                                    const updated = [...vehicleCriteria]
                                    updated[idx].response = true
                                    setVehicleCriteria(updated)
                                  }}
                                  className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-slate-300"
                                />
                              </label>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <label className="inline-flex cursor-pointer items-center justify-center">
                                <input
                                  type="radio"
                                  name={`crit_${item.key}`}
                                  checked={item.response === false}
                                  onChange={() => {
                                    const updated = [...vehicleCriteria]
                                    updated[idx].response = false
                                    setVehicleCriteria(updated)
                                  }}
                                  className="h-4 w-4 text-rose-600 focus:ring-rose-500 border-slate-300"
                                />
                              </label>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                placeholder="Remarks, if any..."
                                value={item.remarks}
                                onChange={(e) => {
                                  const updated = [...vehicleCriteria]
                                  updated[idx].remarks = e.target.value
                                  setVehicleCriteria(updated)
                                }}
                                className="w-full rounded-md border border-slate-200 px-2.5 py-1 text-xs focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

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
          <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 w-full">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-sm sm:text-base font-semibold text-slate-900 break-words">
                Recent Records: {activeSubcategory} ({gate})
              </span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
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
                className="shrink-0"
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

        {/* Mobile Card-Based List View (< sm) */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {filteredRecords.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-slate-400">
              {hasActiveFilters
                ? 'No records match the current filter criteria'
                : 'No records found for this register'}
            </div>
          ) : (
            filteredRecords.map((r, idx) => {
              // Extract primary display columns for the card
              const colsToDisplay = (tableSchema || [])
                .filter((c) => !shouldOmitFormField(c.name, tableSchema) && c.name !== 'out_at' && c.name !== 'photo')
                .slice(0, 4)

              return (
                <div
                  key={r.id}
                  className={`p-4 active:bg-slate-100 transition flex flex-col gap-2.5 ${
                    idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                  }`}
                >
                  {/* Top Row: Date/Time + Gate + Status / Action */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {r.photo ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ src: r.photo, title: `Register Entry Photo (${r.gate || gate} - ${activeSubcategory})` })}
                          className="group relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 shadow-2xs"
                        >
                          <img src={r.photo} alt="Register photo" className="h-full w-full object-cover" />
                        </button>
                      ) : null}
                      <div>
                        <span className="font-semibold text-xs text-slate-800 block">
                          {r.created_at ? new Date(r.created_at).toLocaleString() : '—'}
                        </span>
                        {(gate === 'All Gates' || r.gate) && (
                          <Badge tone="info">{r.gate || gate}</Badge>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {hasOutAtColumn && (
                        r.out_at ? (
                          <Badge tone="neutral">Exited</Badge>
                        ) : (
                          <Badge tone="amber">Inside</Badge>
                        )
                      )}
                      {hasOutAtColumn && r.out_at === null && (
                        <Button size="sm" tone="secondary" icon={LogOut} onClick={() => checkout(r.id)}>
                          Exit
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Dynamic Fields Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                    {colsToDisplay.map((c) => {
                      const val = r[c.name]
                      let displayVal = val || '—'
                      if (isTimeField(c) && val) {
                        const d = new Date(val)
                        displayVal = !isNaN(d.getTime()) ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : val
                      }
                      return (
                        <div key={c.name} className="truncate">
                          <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block truncate">
                            {formatRegisterColLabel(c.name)}
                          </span>
                          <span className="font-medium text-slate-800 text-xs block truncate" title={String(displayVal)}>
                            {String(displayVal)}
                          </span>
                        </div>
                      )
                    })}
                    {r.recorded_by_name && (
                      <div className="truncate">
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Logged By</span>
                        <span className="font-medium text-slate-700 text-xs block truncate">{r.recorded_by_name}</span>
                      </div>
                    )}
                    {hasOutAtColumn && r.out_at && (
                      <div className="truncate">
                        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Out Time</span>
                        <span className="font-medium text-slate-700 text-xs block truncate">{new Date(r.out_at).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  {/* Special subcategory card widgets */}
                  {activeSubcategory === 'Vendor Returnable Tools Slips' && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80 text-xs">
                      <div>
                        {(() => {
                          const items = r.items || []
                          const totalIn = items.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0), 0)
                          const totalOut = items.reduce((sum, it) => sum + (it.quantity_taken_out != null ? parseFloat(it.quantity_taken_out) : 0), 0)
                          const isVerified = Boolean(r.tools_taken_by_name || r.security_name_at_exit)
                          return (
                            <div className="leading-tight">
                              <span className="font-semibold text-slate-800">{items.length} items ({totalIn} in)</span>
                              <div className={`text-[11px] font-medium ${isVerified ? (totalOut === totalIn ? 'text-emerald-700' : 'text-amber-700') : 'text-amber-600'}`}>
                                {isVerified ? `${totalOut} out (${totalOut === totalIn ? 'Matched' : 'Discrepancy'})` : 'Pending Exit Verification'}
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                      <Button
                        size="sm"
                        tone={Boolean(r.tools_taken_by_name || r.security_name_at_exit) ? 'secondary' : 'primary'}
                        icon={Boolean(r.tools_taken_by_name || r.security_name_at_exit) ? CheckCircle2 : LogOut}
                        onClick={() => openExitVerificationModal(r)}
                      >
                        {Boolean(r.tools_taken_by_name || r.security_name_at_exit) ? 'View Exit' : 'Verify'}
                      </Button>
                    </div>
                  )}

                  {activeSubcategory === 'Vehicle Condition Forms' && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100/80 text-xs">
                      {(() => {
                        const responses = r.responses || []
                        const score = responses.reduce((sum, crit) => crit.response ? sum + (Number(crit.weight) || 0) : sum, 0)
                        const maxScore = responses.reduce((sum, crit) => sum + (Number(crit.weight) || 0), 0) || 100
                        const pass = score >= 80
                        return (
                          <>
                            <span className="font-semibold text-slate-800">Vehicle Condition:</span>
                            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${pass ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
                              {score} / {maxScore} ({pass ? 'PASSED' : 'REJECTED'})
                            </span>
                          </>
                        )
                      })()}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Desktop Table View (>= sm) */}
        <div className="hidden sm:block w-full overflow-x-auto">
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

      {/* Exit Verification Modal for Vendor Returnable Tools Slips */}
      {exitModalSlip && (
        <Modal
          open={Boolean(exitModalSlip)}
          title={`Exit Verification: Slip #${exitModalSlip.slip_number || exitModalSlip.id}`}
          onClose={() => setExitModalSlip(null)}
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <Button type="button" tone="secondary" onClick={() => setExitModalSlip(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                tone="primary"
                icon={CheckCircle2}
                disabled={busy}
                onClick={submitExitVerification}
              >
                {busy ? 'Saving...' : 'Confirm Exit Verification'}
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-indigo-900">
              <div className="font-semibold text-sm text-indigo-950">
                {exitModalSlip.vendor_company_name || 'Vendor Tools Consignment'}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-indigo-700">
                <span>Brought by: <strong>{exitModalSlip.tools_brought_by_name || '—'}</strong></span>
                <span>Entry Security: <strong>{exitModalSlip.security_name_at_entry || '—'}</strong></span>
                <span>Date: <strong>{exitModalSlip.register_date ? exitModalSlip.register_date.slice(0, 10) : '—'}</strong></span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Cross-Verification of Tools (Exit vs Entry)
                </span>
                <span className="text-[11px] text-slate-500">
                  Inspect and record verified counts
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100/70 font-semibold text-slate-600">
                      <th className="px-3 py-2 w-12 text-center">Sl. No.</th>
                      <th className="px-3 py-2">Description of Tools</th>
                      <th className="px-3 py-2 w-20 text-right">Qty In</th>
                      <th className="px-3 py-2 w-28 text-right">Qty Taken Out</th>
                      <th className="px-3 py-2">Status / Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {exitVerificationData.items.map((it, idx) => {
                      const qtyIn = parseFloat(it.quantity) || 0
                      const qtyOut = parseFloat(it.quantity_taken_out) || 0
                      const isMatch = qtyOut === qtyIn
                      const isShort = qtyOut < qtyIn
                      const isExcess = qtyOut > qtyIn

                      return (
                        <tr key={it.id || idx} className="hover:bg-slate-50/50">
                          <td className="px-3 py-2 text-center font-mono text-slate-400">
                            {it.line_serial_number || idx + 1}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {it.description_of_tools || '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-700">
                            {it.quantity}
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min="0"
                              value={it.quantity_taken_out}
                              onChange={(e) => {
                                const updated = [...exitVerificationData.items]
                                updated[idx].quantity_taken_out = e.target.value
                                setExitVerificationData({ ...exitVerificationData, items: updated })
                              }}
                              className={`w-full rounded-md border px-2.5 py-1 text-right text-xs font-bold focus:outline-none ${
                                isMatch
                                  ? 'border-emerald-300 bg-emerald-50/50 text-emerald-900 focus:border-emerald-500'
                                  : isShort
                                  ? 'border-amber-300 bg-amber-50/50 text-amber-900 focus:border-amber-500'
                                  : 'border-blue-300 bg-blue-50/50 text-blue-900 focus:border-blue-500'
                              }`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex shrink-0 items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  isMatch
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isShort
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {isMatch ? 'All Out' : isShort ? `Short by ${qtyIn - qtyOut}` : `Excess by ${qtyOut - qtyIn}`}
                              </span>
                              <input
                                type="text"
                                placeholder="Verification note..."
                                value={it.remarks}
                                onChange={(e) => {
                                  const updated = [...exitVerificationData.items]
                                  updated[idx].remarks = e.target.value
                                  setExitVerificationData({ ...exitVerificationData, items: updated })
                                }}
                                className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs focus:border-brand-500 focus:outline-none"
                              />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Exit Personnel Details */}
            <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100 text-xs">
              <Field label="Tools Taken By (Name)" required>
                <Input
                  type="text"
                  placeholder="Enter vendor representative taking tools..."
                  value={exitVerificationData.tools_taken_by_name}
                  onChange={(e) =>
                    setExitVerificationData({ ...exitVerificationData, tools_taken_by_name: e.target.value })
                  }
                />
              </Field>

              <Field label="Tools Taken Date" required>
                <Input
                  type="date"
                  value={exitVerificationData.tools_taken_by_date}
                  onChange={(e) =>
                    setExitVerificationData({ ...exitVerificationData, tools_taken_by_date: e.target.value })
                  }
                />
              </Field>

              <Field label="Checked By Security (Exit)" required>
                <Input
                  type="text"
                  placeholder="Enter security officer name..."
                  value={exitVerificationData.security_name_at_exit}
                  onChange={(e) =>
                    setExitVerificationData({ ...exitVerificationData, security_name_at_exit: e.target.value })
                  }
                />
              </Field>

              <Field label="Security Exit Date" required>
                <Input
                  type="date"
                  value={exitVerificationData.security_date_at_exit}
                  onChange={(e) =>
                    setExitVerificationData({ ...exitVerificationData, security_date_at_exit: e.target.value })
                  }
                />
              </Field>
            </div>
          </div>
        </Modal>
      )}

      {/* Vehicle Condition Responses Detail Modal */}
      {detailModalForm && (
        <Modal
          open={Boolean(detailModalForm)}
          title={`Vehicle Condition Assessment: ${detailModalForm.vehicle_number || 'Record #' + detailModalForm.id}`}
          onClose={() => setDetailModalForm(null)}
          footer={
            <div className="flex items-center justify-end w-full">
              <Button type="button" tone="secondary" onClick={() => setDetailModalForm(null)}>
                Close
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs text-indigo-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-indigo-950">
                    Vehicle: {detailModalForm.vehicle_number || 'N/A'}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-indigo-700">
                    <span>Category: <strong>{detailModalForm.vehicle_category || '—'}</strong></span>
                    <span>Gate: <strong>{detailModalForm.gate || gate}</strong></span>
                    <span>Recorded By: <strong>{detailModalForm.recorded_by_name || 'Security'}</strong></span>
                    <span>Date: <strong>{new Date(detailModalForm.created_at || detailModalForm.assessed_at).toLocaleString()}</strong></span>
                  </div>
                </div>
                {(() => {
                  const responses = detailModalForm.responses || []
                  const score = responses.reduce((sum, crit) => crit.response ? sum + (Number(crit.weight) || 0) : sum, 0)
                  const max = responses.reduce((sum, crit) => sum + (Number(crit.weight) || 0), 0) || 100
                  const pass = score >= 80
                  return (
                    <div className="flex flex-col items-end">
                      <span className={`text-lg font-black ${pass ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {score} / {max} pts
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${pass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {pass ? 'Pass / Fit for Entry' : 'Deficiency Identified'}
                      </span>
                    </div>
                  )
                })()}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100/70 font-semibold text-slate-700">
                    <th className="px-3.5 py-2.5">Criteria</th>
                    <th className="px-3 py-2.5 w-20 text-center">Weight</th>
                    <th className="px-3 py-2.5 w-24 text-center">Status</th>
                    <th className="px-3.5 py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailModalForm.responses || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3.5 py-4 text-center text-slate-400">
                        No criteria response details stored for this record.
                      </td>
                    </tr>
                  ) : (
                    detailModalForm.responses.map((item, idx) => (
                      <tr key={item.id || idx} className="hover:bg-slate-50/50">
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          {item.criterion}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-slate-600">
                          {item.weight != null ? `${item.weight} pts` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {item.response === true ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              <Check size={12} /> Yes
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                              <X size={12} /> No
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">
                          {item.remarks || <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {detailModalForm.remarks && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 border border-slate-200">
                <span className="font-semibold text-slate-900">General Remarks: </span>
                {detailModalForm.remarks}
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
