import { useState } from 'react'
import {
  FileDown,
  FileSpreadsheet,
  Printer,
  Calendar,
  Filter,
  Search,
  ArrowRight,
  FileOutput,
  FileText,
  Scale,
  Users,
  CheckCircle2,
  Clock,
  Layers
} from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { PASS_TYPES, daysAgo, today } from '../constants.js'
import { Button, Card, ErrorState, Field, Input, Loading, PageHeader, Select, Tabs } from '../components/ui.jsx'

export default function Reports() {
  const { toast } = useAuth()
  const [report, setReport] = useState('gate-passes')
  const [filters, setFilters] = useState({
    from: daysAgo(30),
    to: today(),
    type: '',
    status: '',
    includeDeleted: ''
  })

  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }))
  const params = {
    ...filters,
    type: report === 'gate-passes' ? filters.type : '',
    includeDeleted: report === 'gate-passes' ? filters.includeDeleted : ''
  }

  const data = useApi(`/reports/${report}${qs(params)}`)

  const exportAs = (format) =>
    api
      .download(`/reports/${report}${qs({ ...params, format })}`, `GPMS_${report}_${today()}.${format}`)
      .catch((e) => toast(e.message, 'error'))

  const handlePrint = (orientation = 'landscape') => {
    // Add dynamic print style for orientation so browser print preview automatically selects Landscape and displays all columns
    const styleId = 'dynamic-report-print-orientation'
    let styleEl = document.getElementById(styleId)
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = styleId
      document.head.appendChild(styleEl)
    }
    styleEl.innerHTML = `@page { size: A4 ${orientation}; margin: 8mm 6mm; }`
    document.body.classList.add('print-landscape')

    const cleanup = () => {
      document.body.classList.remove('print-landscape')
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl)
      }
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    
    setTimeout(() => {
      window.print()
    }, 50)
  }

  const rowCount = data.data?.rows?.length || 0

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <PageHeader
        crumbs={['Store', 'Reports & Export']}
        title="Reports & Data Export"
        subtitle="Generate MIS audit registers, export data for SAP / ERP reconciliation, or download CSV/Excel spreadsheets."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button tone="secondary" icon={FileDown} onClick={() => exportAs('csv')}>
              Export CSV
            </Button>
            <Button tone="secondary" icon={FileSpreadsheet} onClick={() => exportAs('xlsx')}>
              Export Excel
            </Button>
            <Button tone="secondary" icon={Printer} onClick={() => handlePrint('landscape')}>
              Print PDF (Landscape)
            </Button>
          </div>
        }
      />

      {/* Modern Filter Card */}
      <div className="no-print w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs overflow-hidden">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-brand-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Report Parameters & Date Filtering
            </h3>
          </div>
          <span className="text-[11px] font-medium text-slate-400">
            Filtered: {rowCount} records
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 items-end w-full min-w-0">
          <Field label="From Date" className="w-full min-w-0">
            <Input
              type="date"
              value={filters.from}
              max={filters.to}
              onChange={(e) => set('from', e.target.value)}
              className="py-2 text-xs sm:text-sm w-full min-w-0"
            />
          </Field>

          <Field label="To Date" className="w-full min-w-0">
            <Input
              type="date"
              value={filters.to}
              min={filters.from}
              onChange={(e) => set('to', e.target.value)}
              className="py-2 text-xs sm:text-sm w-full min-w-0"
            />
          </Field>

          {report === 'gate-passes' && (
            <Field label="Pass Category" className="w-full min-w-0">
              <Select
                placeholder="All Pass Types"
                value={filters.type}
                onChange={(e) => set('type', e.target.value)}
                options={Object.entries(PASS_TYPES).map(([k, v]) => ({ value: k, label: v.label }))}
                className="py-2 text-xs sm:text-sm w-full min-w-0"
              />
            </Field>
          )}

          <Field label="Approval / Clearance Status" className="w-full min-w-0">
            <Select
              placeholder="All Statuses"
              value={filters.status}
              onChange={(e) => set('status', e.target.value)}
              options={['Pending', 'Approved', 'Rejected']}
              className="py-2 text-xs sm:text-sm w-full min-w-0"
            />
          </Field>

          {report === 'gate-passes' ? (
            <label className="flex items-center gap-2 pb-2 text-xs font-medium text-slate-700 cursor-pointer w-full min-w-0">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 shrink-0"
                checked={filters.includeDeleted === 'true'}
                onChange={(e) => set('includeDeleted', e.target.checked ? 'true' : '')}
              />
              <span className="truncate">Include Voided / Deleted</span>
            </label>
          ) : (
            <div className="hidden lg:block" />
          )}
        </div>
      </div>

      {/* Main Table Card with Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="no-print border-b border-slate-200 bg-slate-50/60 px-5 pt-2 flex items-center justify-between">
          <Tabs
            value={report}
            onChange={setReport}
            tabs={[
              { value: 'gate-passes', label: 'Gate Passes Register' },
              { value: 'visitors', label: 'Visitors & Health (FORM-1839)' },
              { value: 'weighments', label: 'Weighbridge Gross/Net Slips' },
            ]}
          />
          <span className="hidden sm:inline-block rounded-md bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 border border-brand-200">
            {rowCount} Records
          </span>
        </div>

        {data.error ? (
          <ErrorState error={data.error} onRetry={data.reload} />
        ) : !data.data ? (
          <Loading />
        ) : (
          <div className="w-full overflow-x-auto">
            <div className="px-5 py-2.5 bg-slate-50/40 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Displaying {rowCount} recorded transaction(s)</span>
              <span className="font-mono text-[11px] text-slate-400">
                Range: {filters.from} to {filters.to}
              </span>
            </div>

            <table className="w-full text-left text-xs whitespace-nowrap min-w-max">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {data.data.columns.map((c) => (
                    <th key={c} className="px-4 py-3">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {data.data.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={data.data.columns.length || 1}
                      className="px-4 py-12 text-center text-sm text-slate-400"
                    >
                      No records found for the selected date range and filter criteria.
                    </td>
                  </tr>
                ) : (
                  data.data.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                      {r.map((v, j) => (
                        <td key={j} className="px-4 py-3 text-slate-700">
                          {typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? (
                            <span className="font-mono text-slate-500">
                              {new Date(v).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                          ) : typeof v === 'string' && ['Approved', 'Pending', 'Rejected'].includes(v) ? (
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                v === 'Approved'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : v === 'Rejected'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {v}
                            </span>
                          ) : (
                            String(v ?? '—')
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
