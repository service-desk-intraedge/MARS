import { useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { 
  Pencil, Plus, Search, Filter, CheckCircle2, XCircle, AlertTriangle, 
  Package, Truck, Briefcase, Users2, Wrench, ChevronLeft, ChevronRight, X 
} from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { UNITS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Input, Loading, Modal, PageHeader, Select } from '../components/ui.jsx'

// Configuration for all 5 Master data types
const MASTERS = {
  materials: {
    label: 'Material / Item',
    icon: Package,
    accent: 'text-violet-600 bg-violet-50',
    description: 'Master list of materials, raw goods, packaging items, and scrap products.',
    fields: [
      { key: 'code', label: 'Material Code', required: true, hint: 'e.g. MAT-2001' },
      { key: 'description', label: 'Item Description', hint: 'e.g. Corrugated Packaging Boxes' },
      { key: 'hsnCode', label: 'HSN/SAC Code', hint: 'e.g. 4819' },
      { key: 'uom', label: 'Unit of Measure', options: UNITS, required: true },
      { key: 'category', label: 'Category', options: ['Raw Material', 'Packaging', 'Finished Goods', 'Scrap', 'Spares'], required: true },
      { key: 'defaultRate', label: 'Default Rate (₹)', type: 'number', hint: 'Unit price in INR' },
    ],
    columns: ['code', 'description', 'hsnCode', 'uom', 'category', 'defaultRate'],
  },
  vendors: {
    label: 'Vendor',
    icon: Truck,
    accent: 'text-blue-600 bg-blue-50',
    description: 'Suppliers, logistics providers, and transporters servicing the facility.',
    fields: [
      { key: 'code', label: 'Vendor Code', required: true, hint: 'e.g. VEN-001' },
      { key: 'name', label: 'Vendor Name', required: true, hint: 'e.g. Bharat Logistics Pvt Ltd' },
      { key: 'gstin', label: 'Primary GSTIN', upper: true, hint: 'e.g. 36AABCB1234F1Z5' },
      { key: 'vendorType', label: 'Vendor Type', options: ['Supplier', 'Transporter', 'Logistics'], required: true },
      { key: 'contactPerson', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'address', label: 'Address' },
    ],
    columns: ['code', 'name', 'gstin', 'vendorType', 'contactPerson', 'phone'],
  },
  contractors: {
    label: 'Contractor',
    icon: Briefcase,
    accent: 'text-amber-600 bg-amber-50',
    description: 'Registered prime contracting firms, valid agreements, and license expiry tracking.',
    fields: [
      { key: 'code', label: 'Contractor Code', required: true, hint: 'e.g. CON-101' },
      { key: 'name', label: 'Name', required: true },
      { key: 'firmName', label: 'Firm / Company Name' },
      { key: 'contactPerson', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'idProof', label: 'ID Proof / License' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'firmName', 'contactPerson', 'idProof', 'validTo'],
  },
  'sub-contractors': {
    label: 'Sub-Contractor',
    icon: Users2,
    accent: 'text-teal-600 bg-teal-50',
    description: 'Sub-contracting entities operating under parent contractor sponsorship.',
    fields: [
      { key: 'code', label: 'Sub-Contractor Code', required: true, hint: 'e.g. SUB-501' },
      { key: 'name', label: 'Name', required: true },
      { key: 'parentContractorId', label: 'Parent Contractor', required: true, lookup: 'contractors' },
      { key: 'phone', label: 'Contact details' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'parentContractorName', 'phone', 'validTo'],
  },
  'service-vendors': {
    label: 'Service Vendor',
    icon: Wrench,
    accent: 'text-indigo-600 bg-indigo-50',
    description: 'On-site facility, housekeeping, security, and AMC service providers.',
    fields: [
      { key: 'code', label: 'Service Vendor Code', required: true, hint: 'e.g. SRV-301' },
      { key: 'name', label: 'Name', required: true },
      { key: 'serviceType', label: 'Service Type', options: ['AMC', 'Housekeeping', 'Canteen', 'Security', 'Pest Control', 'Other'] },
      { key: 'phone', label: 'Contact details' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Contract Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'serviceType', 'phone', 'validTo'],
  },
}

const COLUMN_LABELS = { 
  code: 'Code',
  description: 'Description',
  name: 'Name',
  hsnCode: 'HSN/SAC',
  uom: 'UOM',
  category: 'Category',
  defaultRate: 'Rate (₹)',
  gstin: 'GSTIN',
  vendorType: 'Type',
  contactPerson: 'Contact Person',
  phone: 'Phone',
  firmName: 'Firm Name',
  idProof: 'ID / License',
  parentContractorName: 'Parent Contractor',
  serviceType: 'Service Type',
  validTo: 'Valid Till',
}

export default function Masters() {
  const { toast } = useAuth()
  const { kind = 'materials' } = useParams()
  const [q, setQ] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 12

  const [edit, setEdit] = useState(null)
  const [errors, setErrors] = useState({})
  const cfg = MASTERS[kind] || MASTERS.materials
  const list = useApi(`/masters/${kind}`)
  const contractors = useApi(kind === 'sub-contractors' ? '/masters/contractors?active=true' : null)

  const today = new Date().toISOString().slice(0, 10)
  const allRows = list.data?.data || []

  // Dynamic category options based on dataset
  const categoryOptions = useMemo(() => {
    if (kind === 'materials') return ['Raw Material', 'Packaging', 'Finished Goods', 'Scrap', 'Spares']
    if (kind === 'vendors') return ['Supplier', 'Transporter', 'Logistics']
    if (kind === 'service-vendors') return ['AMC', 'Housekeeping', 'Canteen', 'Security', 'Pest Control', 'Other']
    return []
  }, [kind])

  // Filtered dataset
  const filteredRows = useMemo(() => {
    return allRows.filter((r) => {
      if (q) {
        const query = q.toLowerCase()
        const match =
          (r.code && r.code.toLowerCase().includes(query)) ||
          (r.name && r.name.toLowerCase().includes(query)) ||
          (r.description && r.description.toLowerCase().includes(query)) ||
          (r.gstin && r.gstin.toLowerCase().includes(query)) ||
          (r.contactPerson && r.contactPerson.toLowerCase().includes(query)) ||
          (r.parentContractorName && r.parentContractorName.toLowerCase().includes(query)) ||
          (r.phone && r.phone.toLowerCase().includes(query))
        if (!match) return false
      }
      if (categoryFilter) {
        if (kind === 'materials' && r.category !== categoryFilter) return false
        if (kind === 'vendors' && r.vendorType !== categoryFilter) return false
        if (kind === 'service-vendors' && r.serviceType !== categoryFilter) return false
      }
      if (statusFilter) {
        if (statusFilter === 'active' && !r.isActive) return false
        if (statusFilter === 'inactive' && r.isActive) return false
        if (statusFilter === 'expired' && !(r.validTo && r.validTo < today)) return false
      }
      return true
    })
  }, [allRows, q, categoryFilter, statusFilter, kind, today])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, page, pageSize])

  // Stat summary counters
  const totalCount = allRows.length
  const activeCount = allRows.filter((r) => r.isActive).length
  const inactiveCount = totalCount - activeCount
  const expiredCount = allRows.filter((r) => r.validTo && r.validTo < today).length

  const save = async () => {
    const body = Object.fromEntries(
      cfg.fields.map((fl) => [
        fl.key,
        edit[fl.key] === '' || edit[fl.key] === undefined
          ? null
          : fl.type === 'number' || fl.lookup
          ? Number(edit[fl.key])
          : edit[fl.key],
      ])
    )
    if (body.phone) {
      body.phone = String(body.phone).trim().replace(/\D/g, '')
      if (body.phone.length > 0 && body.phone.length !== 10) {
        setErrors({ phone: 'Enter a valid 10-digit mobile number' })
        toast('Phone number must be exactly 10 digits', 'error')
        return
      }
    }
    if (kind === 'vendors') {
      body.gstinList = (edit.gstinList || []).filter((g) => g.gstin && g.gstin.trim())
    }
    try {
      await (edit.id ? api.put(`/masters/${kind}/${edit.id}`, body) : api.post(`/masters/${kind}`, body))
      toast(`${cfg.label} ${edit.id ? 'updated' : 'added'}`)
      setEdit(null)
      list.reload()
    } catch (err) {
      setErrors(err.status === 409 ? { code: 'This code already exists' } : err.fields || {})
      const errList = Object.values(err.fields || {})
      if (errList.length > 0) {
        toast(`Validation error: ${errList[0]}`, 'error')
      } else {
        toast(err.message || 'Failed to save', 'error')
      }
    }
  }

  const toggle = async (r) => {
    try {
      await api.patch(`/masters/${kind}/${r.id}/active`, { isActive: !r.isActive })
      toast(`${r.name || r.code} ${r.isActive ? 'deactivated' : 'activated'}`)
      list.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const addGstinRow = () => {
    setEdit((prev) => ({
      ...prev,
      gstinList: [...(prev.gstinList || []), { gstin: '', state: '', address: '', contactPerson: '', phone: '' }],
    }))
  }

  const updateGstinRow = (idx, field, val) => {
    setEdit((prev) => ({
      ...prev,
      gstinList: (prev.gstinList || []).map((row, i) => (i === idx ? { ...row, [field]: val } : row)),
    }))
  }

  const removeGstinRow = (idx) => {
    setEdit((prev) => ({
      ...prev,
      gstinList: (prev.gstinList || []).filter((_, i) => i !== idx),
    }))
  }

  const IconComponent = cfg.icon || Package

  return (
    <>
      <PageHeader
        crumbs={['Master Data', cfg.label]}
        title={`Master Data: ${cfg.label}`}
        subtitle={cfg.description}
        actions={
          <Button icon={Plus} onClick={() => { setErrors({}); setEdit({ gstinList: [] }) }}>
            Add {cfg.label}
          </Button>
        }
      />

      {/* KPI Stats summary */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Records</span>
            <div className={`p-1.5 rounded-lg ${cfg.accent}`}>
              <IconComponent size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{totalCount}</div>
          <div className="mt-1 text-[11px] text-slate-400">All registered items</div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Active</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-emerald-700">{activeCount}</div>
          <div className="mt-1 text-[11px] text-slate-400">Operational & available</div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Inactive</span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <XCircle size={16} />
            </div>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-600">{inactiveCount}</div>
          <div className="mt-1 text-[11px] text-slate-400">Disabled records</div>
        </div>

        {cfg.columns.includes('validTo') ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">Expired</span>
              <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
                <AlertTriangle size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-rose-700">{expiredCount}</div>
            <div className="mt-1 text-[11px] text-slate-400">Past agreement date</div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Filtered</span>
              <div className="p-1.5 rounded-lg bg-slate-50 text-slate-600">
                <Filter size={16} />
              </div>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-800">{filteredRows.length}</div>
            <div className="mt-1 text-[11px] text-slate-400">Current search results</div>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <Card className="mb-6 border border-slate-200/80 shadow-2xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
          <div className="relative sm:col-span-5 lg:col-span-6">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1) }}
              placeholder={`Search ${cfg.label.toLowerCase()} by code, name, detail...`}
              className="pl-9 pr-8 text-xs sm:text-sm py-2"
            />
            {q && (
              <button
                type="button"
                onClick={() => { setQ(''); setPage(1) }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {categoryOptions.length > 0 && (
            <div className="sm:col-span-4 lg:col-span-3">
              <select
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-2xs focus:border-brand-500 focus:outline-none"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}
              >
                <option value="">All Categories / Types</option>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          <div className={categoryOptions.length > 0 ? "sm:col-span-3 lg:col-span-3" : "sm:col-span-7 lg:col-span-6"}>
            <select
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-2xs focus:border-brand-500 focus:outline-none"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
              {cfg.columns.includes('validTo') && <option value="expired">Expired Only</option>}
            </select>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-800">{filteredRows.length}</strong> {cfg.label.toLowerCase()} records
          </span>
          <div className="flex items-center gap-2">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                title="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                title="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Main Table view / Mobile Cards */}
      <Card pad={false} className="border border-slate-200/80 overflow-hidden shadow-2xs">
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <Loading />
        ) : (
          <>
            {/* Mobile Card-Based List View (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <div className="px-5 py-12 text-center text-sm text-slate-400">
                  No {cfg.label.toLowerCase()} records found matching your filters.
                </div>
              ) : (
                paginatedRows.map((r, idx) => (
                  <div
                    key={r.id}
                    className={`p-4 transition flex flex-col gap-2.5 ${
                      idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    {/* Top Row: Code + Name/Description + Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-brand-700 tracking-tight">
                            {r.code}
                          </span>
                          {(r.category || r.vendorType || r.serviceType) && (
                            <Badge tone="neutral">
                              {r.category || r.vendorType || r.serviceType}
                            </Badge>
                          )}
                        </div>
                        <div className="font-semibold text-slate-900 text-xs mt-1 truncate">
                          {r.description || r.name || '—'}
                        </div>
                      </div>

                      <div className="shrink-0">
                        <Badge tone={r.isActive ? 'Active' : 'Inactive'}>
                          {r.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </div>

                    {/* Middle Details Grid - Tailored dynamically for the active tab */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
                      {kind === 'materials' && (
                        <>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">HSN/SAC</span>
                            <span className="font-mono text-slate-700 text-xs block">{r.hsnCode || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">UOM</span>
                            <span className="font-semibold text-slate-800 text-xs block">{r.uom || '—'}</span>
                          </div>
                          <div className="col-span-2 pt-1 border-t border-slate-200/50 flex items-center justify-between">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Default Rate:</span>
                            <span className="font-bold text-slate-900 text-xs">
                              {r.defaultRate !== null && r.defaultRate !== undefined ? `₹${Number(r.defaultRate).toLocaleString('en-IN')}` : '—'}
                            </span>
                          </div>
                        </>
                      )}

                      {kind === 'vendors' && (
                        <>
                          <div className="col-span-2">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">GSTIN</span>
                            <div className="inline-flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="font-mono text-slate-700 text-xs">{r.gstin || '—'}</span>
                              {r.gstinList && r.gstinList.length > 0 && (
                                <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700 border border-blue-200">
                                  +{r.gstinList.length} GST
                                </span>
                              )}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Contact Person</span>
                            <span className="font-medium text-slate-700 text-xs block truncate">{r.contactPerson || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Phone</span>
                            <span className="font-mono text-slate-700 text-xs block truncate">{r.phone || '—'}</span>
                          </div>
                        </>
                      )}

                      {kind === 'contractors' && (
                        <>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Firm Name</span>
                            <span className="font-medium text-slate-700 text-xs block truncate">{r.firmName || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Contact Person</span>
                            <span className="font-medium text-slate-700 text-xs block truncate">{r.contactPerson || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">ID Proof / License</span>
                            <span className="font-mono text-slate-700 text-xs block truncate">{r.idProof || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Valid Till</span>
                            <span className={`text-xs block ${r.validTo < today ? 'font-semibold text-rose-600' : 'font-medium text-slate-800'}`}>
                              {r.validTo || '—'} {r.validTo && r.validTo < today && '(Expired)'}
                            </span>
                          </div>
                        </>
                      )}

                      {kind === 'sub-contractors' && (
                        <>
                          <div className="col-span-2">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Parent Contractor</span>
                            <span className="font-semibold text-slate-800 text-xs block truncate">{r.parentContractorName || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Contact</span>
                            <span className="font-mono text-slate-700 text-xs block truncate">{r.phone || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Valid Till</span>
                            <span className={`text-xs block ${r.validTo < today ? 'font-semibold text-rose-600' : 'font-medium text-slate-800'}`}>
                              {r.validTo || '—'} {r.validTo && r.validTo < today && '(Expired)'}
                            </span>
                          </div>
                        </>
                      )}

                      {kind === 'service-vendors' && (
                        <>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Service Type</span>
                            <span className="font-semibold text-slate-800 text-xs block">{r.serviceType || '—'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Contact</span>
                            <span className="font-mono text-slate-700 text-xs block truncate">{r.phone || '—'}</span>
                          </div>
                          <div className="col-span-2 pt-1 border-t border-slate-200/50 flex items-center justify-between">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Contract Valid Till:</span>
                            <span className={`text-xs ${r.validTo < today ? 'font-semibold text-rose-600' : 'font-medium text-slate-800'}`}>
                              {r.validTo || '—'} {r.validTo && r.validTo < today && '(Expired)'}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Bottom Row: Actions */}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100/80">
                      <button
                        type="button"
                        onClick={() => { setErrors({}); setEdit({ ...r, gstinList: r.gstinList || [] }) }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggle(r)}
                        className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition shadow-2xs ${
                          r.isActive
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {r.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table view (>= sm) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {cfg.columns.map((c) => (
                      <th key={c} className="px-4 py-3.5 whitespace-nowrap">
                        {COLUMN_LABELS[c] || c}
                      </th>
                    ))}
                    <th className="px-4 py-3.5 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3.5 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={cfg.columns.length + 2} className="px-5 py-12 text-center text-sm text-slate-400">
                        No {cfg.label.toLowerCase()} records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((r, idx) => (
                      <tr
                        key={r.id}
                        className={`transition-colors ${idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-brand-50/40`}
                      >
                        {cfg.columns.map((c) => (
                          <td key={c} className="px-4 py-3.5 align-middle">
                            {c === 'code' ? (
                              <span className="font-semibold text-brand-700 whitespace-nowrap">{r.code}</span>
                            ) : c === 'validTo' ? (
                              <span className={`whitespace-nowrap ${r.validTo < today ? 'font-semibold text-rose-600' : 'text-slate-700'}`}>
                                {r.validTo || '—'}
                                {r.validTo && r.validTo < today && (
                                  <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                                    Expired
                                  </span>
                                )}
                              </span>
                            ) : c === 'gstin' && kind === 'vendors' ? (
                              <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span className="font-mono text-slate-700">{r.gstin || '—'}</span>
                                {r.gstinList && r.gstinList.length > 0 && (
                                  <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                                    +{r.gstinList.length} GST
                                  </span>
                                )}
                              </div>
                            ) : c === 'defaultRate' ? (
                              <span className="font-medium text-slate-800 whitespace-nowrap">
                                {r.defaultRate !== null && r.defaultRate !== undefined ? `₹${Number(r.defaultRate).toLocaleString('en-IN')}` : '—'}
                              </span>
                            ) : c === 'category' || c === 'vendorType' || c === 'serviceType' ? (
                              <Badge tone="neutral">{r[c] || '—'}</Badge>
                            ) : (
                              <span className="text-slate-700 max-w-[200px] truncate block" title={r[c]}>
                                {r[c] || '—'}
                              </span>
                            )}
                          </td>
                        ))}
                        <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                          <Badge tone={r.isActive ? 'Active' : 'Inactive'}>
                            {r.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => { setErrors({}); setEdit({ ...r, gstinList: r.gstinList || [] }) }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-300 transition"
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(r)}
                              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                r.isActive
                                  ? 'border border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                                  : 'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {r.isActive ? 'Deactivate' : 'Activate'}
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

      {/* Add / Edit Modal */}
      <Modal 
        open={!!edit} 
        title={`${edit?.id ? 'Edit' : 'Add'} ${cfg.label}`} 
        onClose={() => setEdit(null)} 
        wide 
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button tone="secondary" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={save}>Save {cfg.label}</Button>
          </div>
        }
      >
        {edit && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
              <div className="mb-3 text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <IconComponent size={14} className="text-brand-600" />
                <span>Basic Details</span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {cfg.fields.map((fl) => (
                  <Field key={fl.key} label={fl.label} required={fl.required} error={errors[fl.key]} hint={fl.hint}>
                    {fl.options ? (
                      <Select 
                        placeholder="Select option" 
                        value={edit[fl.key] ?? ''} 
                        onChange={(e) => setEdit({ ...edit, [fl.key]: e.target.value })} 
                        options={fl.options} 
                      />
                    ) : fl.lookup ? (
                      <Select 
                        placeholder="Select contractor" 
                        value={edit[fl.key] ?? ''} 
                        onChange={(e) => setEdit({ ...edit, [fl.key]: e.target.value })} 
                        options={(contractors.data?.data || []).map((c) => ({ value: c.id, label: c.name }))} 
                      />
                    ) : (
                      <Input 
                        type={fl.type || 'text'} 
                        value={edit[fl.key] ?? ''} 
                        onChange={(e) => {
                          const val = fl.key === 'phone'
                            ? e.target.value.replace(/\D/g, '').slice(0, 10)
                            : (fl.upper ? e.target.value.toUpperCase() : e.target.value)
                          setEdit({ ...edit, [fl.key]: val })
                        }} 
                        placeholder={fl.key === 'phone' ? 'e.g. 9876543210' : (fl.hint || `Enter ${fl.label.toLowerCase()}`)}
                      />
                    )}
                  </Field>
                ))}
              </div>
            </div>

            {kind === 'vendors' && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">Additional GSTIN / State Branch Locations</h4>
                    <p className="text-xs text-slate-500">Register branch-specific GSTINs with their corresponding state and address.</p>
                  </div>
                  <Button size="sm" tone="secondary" icon={Plus} onClick={addGstinRow}>
                    Add GSTIN
                  </Button>
                </div>

                {(!edit.gstinList || edit.gstinList.length === 0) ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    No additional branch GSTINs registered. Click "+ Add GSTIN" if this vendor bills across multiple states.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {edit.gstinList.map((g, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">GSTIN Branch #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => removeGstinRow(idx)}
                            className="text-xs text-rose-600 hover:text-rose-800 font-medium"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field
                            label="GSTIN Number *"
                            hint="15-character alphanumeric GSTIN"
                            error={errors[`gstinList.${idx}.gstin`]}
                          >
                            <Input
                              value={g.gstin || ''}
                              onChange={(e) => updateGstinRow(idx, 'gstin', e.target.value.toUpperCase().trim())}
                              placeholder="e.g. 27AABCB1234F1Z1"
                            />
                          </Field>
                          <Field label="State / Branch Name" hint="e.g. Maharashtra Branch / Pune Unit">
                            <Input
                              value={g.state || ''}
                              onChange={(e) => updateGstinRow(idx, 'state', e.target.value)}
                              placeholder="Branch identifier"
                            />
                          </Field>
                          <Field label="Branch Address" className="sm:col-span-2">
                            <Input
                              value={g.address || ''}
                              onChange={(e) => updateGstinRow(idx, 'address', e.target.value)}
                              placeholder="Branch physical address"
                            />
                          </Field>
                          <Field label="Contact Person">
                            <Input
                              value={g.contactPerson || ''}
                              onChange={(e) => updateGstinRow(idx, 'contactPerson', e.target.value)}
                              placeholder="Local contact name"
                            />
                          </Field>
                          <Field label="Phone" hint="10-digit mobile number">
                            <Input
                              value={g.phone || ''}
                              onChange={(e) => updateGstinRow(idx, 'phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                              placeholder="e.g. 9876543210"
                            />
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
