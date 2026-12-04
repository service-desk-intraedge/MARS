import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { qs, useApi } from '../api.js'
import { PASS_TYPES, daysAgo, today } from '../constants.js'
import { Card, ErrorState, Field, Input, Loading, PageHeader, Stat, inr } from '../components/ui.jsx'

const STATUS_COLORS = { Pending: '#f59e0b', Approved: '#10b981', Rejected: '#f43f5e' }
const axis = { tick: { fontSize: 12, fill: '#64748b' }, axisLine: false, tickLine: false }

function RiskBadge({ level }) {
  const styles = {
    High: 'bg-rose-50 text-rose-700 border-rose-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${
        styles[level] || styles.Low
      }`}
    >
      {level || 'Low'} Risk
    </span>
  )
}

function StatDelta({ current, previous, isCurrency = false, isWeight = false, suffix = '' }) {
  if (previous === undefined || previous === null) return null
  const diff = current - previous
  if (diff === 0) return <span className="text-[10px] text-slate-400 font-normal ml-1">(=)</span>

  const isPositive = diff > 0
  const color = isPositive ? 'text-emerald-600' : 'text-slate-500'
  const sign = isPositive ? '↑ +' : '↓ '

  let formattedDiff = Math.abs(diff).toLocaleString('en-IN')
  if (isCurrency) formattedDiff = inr(Math.abs(diff))
  else if (isWeight) formattedDiff = `${Math.abs(diff).toFixed(2)} MT`
  else if (suffix) formattedDiff = `${Math.abs(diff)}${suffix}`

  return (
    <span className={`text-[11px] font-medium ml-1.5 ${color}`} title={`Previous: ${previous}`}>
      {sign}
      {formattedDiff}
    </span>
  )
}

export default function Analytics() {
  // Default tab is 'standard' (Operational Volume) as requested
  const [tab, setTab] = useState('standard') // 'standard' | 'superAdminAi'
  const [range, setRange] = useState({ from: daysAgo(30), to: today() })

  // Standard analytics hook (loaded by default)
  const { data: stdData, error: stdError, reload: stdReload } = useApi(
    `/dashboard/analytics${qs(range)}`
  )

  // Lazy-load Super Admin AI Analytics only when the Super Admin switches to the tab
  const {
    data: aiData,
    error: aiError,
    reload: aiReload,
    loading: aiLoading,
  } = useApi(tab === 'superAdminAi' ? '/ai/analytics' : null)

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <PageHeader
          crumbs={['Admin', 'Analytics']}
          title={tab === 'standard' ? 'Analytics Dashboard' : 'Super Admin AI Analytics Hub'}
          subtitle={
            tab === 'standard'
              ? 'Volume trends, pass classifications, and approval turnaround across the plant.'
              : 'Multi-domain logistics volumes, financial valuations, LLM diagnostics, and historical comparisons.'
          }
        />
        {/* Interchanged tabs: Operational Volume first, AI Analytics second */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('standard')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              tab === 'standard'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📊 Operational Volume
          </button>
          <button
            type="button"
            onClick={() => setTab('superAdminAi')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              tab === 'superAdminAi'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🤖 Super Admin AI Analytics
          </button>
        </div>
      </div>

      {tab === 'standard' ? (
        <StandardAnalyticsView
          data={stdData}
          error={stdError}
          reload={stdReload}
          range={range}
          setRange={setRange}
        />
      ) : (
        <SuperAdminAiView
          data={aiData}
          error={aiError}
          reload={aiReload}
          loading={aiLoading}
        />
      )}
    </>
  )
}

function SuperAdminAiView({ data, error, reload, loading }) {
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const { data: historyList, reload: reloadHistory } = useApi('/ai/history')

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data || loading) return <Loading label="Generating Super Admin AI Insights & Comparing History…" />

  const { metrics, ai, previous } = data
  const { gatePasses, approvals, weighbridge, rgpAndScrap, masterData } = metrics
  const prevMetrics = previous?.metrics || null
  const c = ai?.categories || {}

  return (
    <div className="space-y-6">
      {/* 🤖 Executive AI Synthesis Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-xl border border-indigo-500/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold tracking-wider uppercase text-indigo-300">
                Super Admin AI Strategic Briefing
              </span>
              {previous && (
                <span className="text-[11px] text-slate-400 bg-white/10 px-2 py-0.5 rounded-full ml-2">
                  Comparing with run from {new Date(previous.created_at).toLocaleDateString()} {new Date(previous.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
            <p className="text-base font-medium leading-relaxed text-slate-100">
              {ai?.executiveSummary || 'Analyzing gate pass operations, valuations, and compliance pipeline...'}
            </p>
          </div>
          <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-5 py-3 rounded-xl border border-white/10">
            <div>
              <div className="text-xs uppercase text-slate-300 font-medium">Ops Health Score</div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-emerald-300">{ai?.healthScore || 92}</span>
                <span className="text-sm font-normal text-slate-300">/100</span>
                {previous?.health_score && (
                  <StatDelta current={ai?.healthScore || 92} previous={previous.health_score} suffix=" pts" />
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1.5 ml-2">
              <button
                type="button"
                onClick={reload}
                className="px-3 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-medium transition-colors shadow-sm"
              >
                Re-Synthesize
              </button>
              <button
                type="button"
                onClick={() => {
                  reloadHistory()
                  setShowHistoryModal(true)
                }}
                className="px-3 py-1 text-[11px] bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition-colors"
              >
                View History ({historyList?.length || 0})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Domain KPI Cards with Logistics, Value & Historical Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* KPI Card 1: Gate Passes */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">📦</span>
                <h3 className="font-semibold text-slate-800">Gate Passes & Movement</h3>
              </div>
              <RiskBadge level={c.gatePasses?.riskLevel} />
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg mb-4 text-xs">
              <div>
                <span className="text-slate-500 block">Total Volume</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{gatePasses.totalPasses}</span>
                  <StatDelta current={gatePasses.totalPasses} previous={prevMetrics?.gatePasses?.totalPasses} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Packages Dispatched</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{gatePasses.totalPackages}</span>
                  <StatDelta current={gatePasses.totalPackages} previous={prevMetrics?.gatePasses?.totalPackages} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Material Value in Transit</span>
                <div className="flex items-baseline flex-wrap">
                  <span className="text-base font-bold text-indigo-700">{inr(gatePasses.totalMaterialValue)}</span>
                  <StatDelta
                    current={gatePasses.totalMaterialValue}
                    previous={prevMetrics?.gatePasses?.totalMaterialValue}
                    isCurrency
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Freight Spend</span>
                <div className="flex items-baseline flex-wrap">
                  <span className="text-base font-bold text-slate-800">{inr(gatePasses.totalFreight)}</span>
                  <StatDelta
                    current={gatePasses.totalFreight}
                    previous={prevMetrics?.gatePasses?.totalFreight}
                    isCurrency
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <div className="font-medium text-slate-700">🤖 AI Diagnostic:</div>
              <p className="bg-indigo-50/60 text-indigo-950 p-2.5 rounded border border-indigo-100/60">
                {c.gatePasses?.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Action:</span> {c.gatePasses?.recommendation}
          </div>
        </div>

        {/* KPI Card 2: Approvals & SLA */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">⏱️</span>
                <h3 className="font-semibold text-slate-800">Approvals & SLA Pipeline</h3>
              </div>
              <RiskBadge level={c.approvals?.riskLevel} />
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg mb-4 text-xs">
              <div>
                <span className="text-slate-500 block">Pending Decisions</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-amber-600">{approvals.pendingDecisions} items</span>
                  <StatDelta current={approvals.pendingDecisions} previous={prevMetrics?.approvals?.pendingDecisions} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Avg SLA Latency</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{approvals.avgApprovalHours} hrs</span>
                  <StatDelta
                    current={approvals.avgApprovalHours}
                    previous={prevMetrics?.approvals?.avgApprovalHours}
                    suffix="h"
                  />
                </div>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500 block">Capital Stuck in Approval Pipeline</span>
                <div className="flex items-baseline flex-wrap">
                  <span className="text-base font-bold text-rose-600">{inr(approvals.pendingValueExposure)}</span>
                  <StatDelta
                    current={approvals.pendingValueExposure}
                    previous={prevMetrics?.approvals?.pendingValueExposure}
                    isCurrency
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <div className="font-medium text-slate-700">🤖 AI Diagnostic:</div>
              <p className="bg-indigo-50/60 text-indigo-950 p-2.5 rounded border border-indigo-100/60">
                {c.approvals?.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Action:</span> {c.approvals?.recommendation}
          </div>
        </div>

        {/* KPI Card 3: Weighbridge & Heavy Logistics */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">⚖️</span>
                <h3 className="font-semibold text-slate-800">Weighbridge & Tonnage</h3>
              </div>
              <RiskBadge level={c.weighbridge?.riskLevel} />
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg mb-4 text-xs">
              <div>
                <span className="text-slate-500 block">Total Net Weight</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{weighbridge.totalNetTonnage.toFixed(2)} MT</span>
                  <StatDelta
                    current={weighbridge.totalNetTonnage}
                    previous={prevMetrics?.weighbridge?.totalNetTonnage}
                    isWeight
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Gross Weight In</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{weighbridge.totalGrossTonnage.toFixed(2)} MT</span>
                  <StatDelta
                    current={weighbridge.totalGrossTonnage}
                    previous={prevMetrics?.weighbridge?.totalGrossTonnage}
                    isWeight
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Slips Processed</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{weighbridge.totalSlips}</span>
                  <StatDelta current={weighbridge.totalSlips} previous={prevMetrics?.weighbridge?.totalSlips} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Avg Dwell Time</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{weighbridge.avgDwellMinutes} min</span>
                  <StatDelta
                    current={weighbridge.avgDwellMinutes}
                    previous={prevMetrics?.weighbridge?.avgDwellMinutes}
                    suffix="m"
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <div className="font-medium text-slate-700">🤖 AI Diagnostic:</div>
              <p className="bg-indigo-50/60 text-indigo-950 p-2.5 rounded border border-indigo-100/60">
                {c.weighbridge?.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Action:</span> {c.weighbridge?.recommendation}
          </div>
        </div>

        {/* KPI Card 4: RGP Overdue & Scrap Realization */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🔄</span>
                <h3 className="font-semibold text-slate-800">RGP Overdue & Scrap Value</h3>
              </div>
              <RiskBadge level={c.rgpAndScrap?.riskLevel} />
            </div>

            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg mb-4 text-xs">
              <div>
                <span className="text-slate-500 block">Active RGP Items</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{rgpAndScrap.totalRgp}</span>
                  <StatDelta current={rgpAndScrap.totalRgp} previous={prevMetrics?.rgpAndScrap?.totalRgp} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Overdue Returns</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-rose-600">{rgpAndScrap.overdueCount} items</span>
                  <StatDelta current={rgpAndScrap.overdueCount} previous={prevMetrics?.rgpAndScrap?.overdueCount} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Overdue Capital at Risk</span>
                <div className="flex items-baseline flex-wrap">
                  <span className="text-base font-bold text-rose-700">{inr(rgpAndScrap.overdueValueExposure)}</span>
                  <StatDelta
                    current={rgpAndScrap.overdueValueExposure}
                    previous={prevMetrics?.rgpAndScrap?.overdueValueExposure}
                    isCurrency
                  />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Scrap Sales Realized</span>
                <div className="flex items-baseline flex-wrap">
                  <span className="text-base font-bold text-emerald-700">{inr(rgpAndScrap.totalScrapValue)}</span>
                  <StatDelta
                    current={rgpAndScrap.totalScrapValue}
                    previous={prevMetrics?.rgpAndScrap?.totalScrapValue}
                    isCurrency
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <div className="font-medium text-slate-700">🤖 AI Diagnostic:</div>
              <p className="bg-indigo-50/60 text-indigo-950 p-2.5 rounded border border-indigo-100/60">
                {c.rgpAndScrap?.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Action:</span> {c.rgpAndScrap?.recommendation}
          </div>
        </div>

        {/* KPI Card 5: Master Data & Governance */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between md:col-span-2 lg:col-span-2">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">🗃️</span>
                <h3 className="font-semibold text-slate-800">Master Data Quality & Compliance</h3>
              </div>
              <RiskBadge level={c.masterData?.riskLevel} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-lg mb-4 text-xs">
              <div>
                <span className="text-slate-500 block">Active Vendors</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{masterData.totalVendors}</span>
                  <StatDelta current={masterData.totalVendors} previous={prevMetrics?.masterData?.totalVendors} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Material Catalog</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">{masterData.totalMaterials}</span>
                  <StatDelta current={masterData.totalMaterials} previous={prevMetrics?.masterData?.totalMaterials} />
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Contractors / Subs</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-slate-800">
                    {masterData.totalContractors} / {masterData.totalSubcontractors}
                  </span>
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Contractors Expiring &lt;30d</span>
                <div className="flex items-baseline">
                  <span className="text-base font-bold text-amber-600">{masterData.expiringContractors}</span>
                  <StatDelta
                    current={masterData.expiringContractors}
                    previous={prevMetrics?.masterData?.expiringContractors}
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5">
              <div className="font-medium text-slate-700">🤖 AI Diagnostic:</div>
              <p className="bg-indigo-50/60 text-indigo-950 p-2.5 rounded border border-indigo-100/60">
                {c.masterData?.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Action:</span> {c.masterData?.recommendation}
          </div>
        </div>
      </div>

      {/* Snapshot History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Historical AI Analytics Snapshots</h3>
                <p className="text-xs text-slate-500">Previous runs saved in PostgreSQL for trend comparison.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-3 flex-1">
              {(!historyList || historyList.length === 0) && (
                <div className="text-center py-8 text-sm text-slate-400">No previous snapshots recorded yet.</div>
              )}
              {historyList?.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-3 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-800">
                      Run #{s.id} · {new Date(s.created_at).toLocaleString()}
                    </div>
                    <div className="text-slate-500 line-clamp-1 mt-0.5">{s.executive_summary}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                      {s.health_score}/100
                    </span>
                    {idx === 0 && (
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-medium">
                        Latest
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StandardAnalyticsView({ data, error, reload, range, setRange }) {
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <Loading />

  const t = data.totals
  const decided = t.approved + t.rejected
  const byType = data.byType.map((r) => ({ ...r, name: PASS_TYPES[r.type]?.short || r.type }))
  const byStatus = [
    { name: 'Approved', value: t.approved || 0, color: '#10b981' },
    { name: 'Pending', value: t.pending || 0, color: '#f59e0b' },
    { name: 'Rejected', value: t.rejected || 0, color: '#f43f5e' },
  ].filter((x) => x.value > 0)

  return (
    <>
      {/* Top Filter & Date Range Bar */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">Analysis Period</span>
          <span className="hidden sm:inline text-xs text-slate-400">· Filter operations, logistics and financial figures</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          <div className="flex-1 sm:flex-initial flex items-center gap-1.5 min-w-[130px]">
            <span className="text-xs font-medium text-slate-500 shrink-0">From</span>
            <input
              type="date"
              value={range.from}
              max={range.to}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
              className="w-full sm:w-auto min-w-0 rounded-lg border border-slate-200 bg-white px-2 sm:px-3 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex-1 sm:flex-initial flex items-center gap-1.5 min-w-[130px]">
            <span className="text-xs font-medium text-slate-500 shrink-0">To</span>
            <input
              type="date"
              value={range.to}
              min={range.from}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
              className="w-full sm:w-auto min-w-0 rounded-lg border border-slate-200 bg-white px-2 sm:px-3 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            onClick={() => reload()}
            className="w-full sm:w-auto shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 active:scale-[0.98] transition"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* High-Level Business KPI Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 mb-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Gate Passes</div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{t.passes}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
              <span className="text-emerald-600 font-semibold">{t.approved} app.</span>
              <span>·</span>
              <span className="text-amber-600 font-semibold">{t.pending} pend.</span>
            </div>
          </div>
          {byType.some((b) => b.Approved + b.Pending + b.Rejected > 0) && (
            <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
              {byType
                .map((b) => ({ name: b.name, total: b.Approved + b.Pending + b.Rejected }))
                .filter((b) => b.total > 0)
                .map((b) => (
                  <span
                    key={b.name}
                    className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    <span>{b.name}:</span>
                    <span className="font-bold text-slate-800">{b.total}</span>
                  </span>
                ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Material Value</div>
          <div className="mt-2 text-2xl font-bold text-indigo-700">{inr(t.totalMaterialValue || 0)}</div>
          <div className="mt-1 text-[11px] text-slate-400">Total goods in transit</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Freight Spend</div>
          <div className="mt-2 text-2xl font-bold text-slate-800">{inr(t.totalFreight || 0)}</div>
          <div className="mt-1 text-[11px] text-slate-400">Dispatched freight</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Approval SLA</div>
          <div className="mt-2 text-2xl font-bold text-blue-600">
            {t.avgTurnaroundHours == null ? '—' : `${t.avgTurnaroundHours.toFixed(1)} h`}
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-medium">
            {decided ? `${Math.round((t.approved / decided) * 100)}% approval rate` : 'No decisions'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Weighbridge Load</div>
          <div className="mt-2 text-2xl font-bold text-slate-800">{t.totalNetWeightMt || 0} <span className="text-xs font-normal text-slate-500">MT</span></div>
          <div className="mt-1 text-[11px] text-slate-500">{t.totalWeighments || 0} gross/tare weighments</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Visitors & Gates</div>
          <div className="mt-2 text-2xl font-bold text-slate-800">{t.visitors || 0}</div>
          <div className="mt-1 text-[11px] text-emerald-600 font-medium">
            {t.visitorsInside || 0} currently on premises
          </div>
        </div>
      </div>

      {/* Main Charts & Analytics Visuals */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Pass Volume by Movement Type" className="lg:col-span-2">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byType} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" {...axis} />
                <YAxis allowDecimals={false} width={35} {...axis} />
                <Tooltip cursor={{ fill: '#f8fafc' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar key="Approved" dataKey="Approved" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar key="Pending" dataKey="Pending" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                <Bar key="Rejected" dataKey="Rejected" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Decision & Status Distribution">
          <div className="h-72 flex flex-col items-center justify-center">
            {byStatus.length === 0 ? (
              <div className="text-xs text-slate-400">No pass activity recorded in this period</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byStatus}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {byStatus.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card title="Daily Movement & Pass Velocity" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.daily.map((d) => ({ day: d.day.slice(5), Passes: d.count }))} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="day" {...axis} />
                <YAxis allowDecimals={false} width={35} {...axis} />
                <Tooltip />
                <Line type="monotone" dataKey="Passes" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3, fill: '#2563eb' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Top Business Partners by Material Value" pad={false}>
          {data.topParties.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No partner movement data in selected range</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.topParties.map((p, idx) => (
                <div key={p.name} className="flex items-center justify-between px-5 py-3.5 text-xs hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-center gap-2.5 truncate">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-slate-800 truncate" title={p.name}>
                      {p.name}
                    </span>
                    <span className="text-[11px] text-slate-400">({p.n} passes)</span>
                  </div>
                  <span className="font-bold text-slate-900 shrink-0">{inr(p.value)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
