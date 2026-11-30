import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowLeftRight,
  FileOutput,
  FileX,
  ShieldAlert,
  Undo2,
  Zap,
  Trash2,
  AlertCircle,
  PlusCircle,
  Clock,
  ArrowUpRight,
  Sparkles,
  ShieldCheck
} from 'lucide-react'
import { useApi } from '../api.js'
import { PASS_TYPES } from '../constants.js'
import { Badge, Card, Loading, PageHeader, Table, fmtDateTime } from '../components/ui.jsx'
import { PassDetailModal } from '../components/PassDetailModal.jsx'

const TYPES = [
  {
    type: 'NRGP',
    title: 'NRGP',
    desc: 'Non-Returnable Outward',
    Icon: FileOutput,
    accent: 'from-blue-500 to-indigo-600',
    lightBg: 'hover:border-blue-300 hover:bg-blue-50/50'
  },
  {
    type: 'RGP',
    title: 'RGP',
    desc: 'Returnable Outward',
    Icon: Undo2,
    accent: 'from-violet-500 to-purple-600',
    lightBg: 'hover:border-violet-300 hover:bg-violet-50/50'
  },
  {
    type: 'SCRAP',
    title: 'Scrap Outward',
    desc: 'Plant Waste & Scrap Sale',
    Icon: FileX,
    accent: 'from-amber-500 to-orange-600',
    lightBg: 'hover:border-amber-300 hover:bg-amber-50/50'
  },
  {
    type: 'INWARD',
    title: 'Inward Pass',
    desc: 'Supplier / PO Receipt',
    Icon: ArrowDownToLine,
    accent: 'from-emerald-500 to-teal-600',
    lightBg: 'hover:border-emerald-300 hover:bg-emerald-50/50'
  },
  {
    type: 'STORE',
    title: 'Store Movement',
    desc: 'Internal Inter-store Transfer',
    Icon: ArrowLeftRight,
    accent: 'from-slate-600 to-slate-800',
    lightBg: 'hover:border-slate-300 hover:bg-slate-50'
  }
]

export default function Direct() {
  const navigate = useNavigate()
  const [selectedPassId, setSelectedPassId] = useState(null)
  const direct = useApi('/gate-passes?direct=true&limit=50')
  const deleted = useApi('/gate-passes?onlyDeleted=true&limit=50')

  const directCount = direct.data?.data?.length || 0
  const deletedCount = deleted.data?.data?.length || 0

  return (
    <div className="w-full max-w-full overflow-hidden space-y-6">
      <PageHeader
        crumbs={['Store', 'Direct Gate Pass']}
        title="Direct Gate Pass"
        subtitle="Elevated authorization for urgent, breakdown, or corrective gate dispatches. Bypasses standard approval; audit-logged with mandatory justification."
      />

      {/* Corporate Audit & Compliance Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 rounded-2xl border border-amber-200/90 bg-linear-to-r from-amber-50/90 via-amber-50/40 to-orange-50/30 p-4 sm:p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-2xs mt-0.5">
            <ShieldAlert size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-950">
                Elevated Privileges & Compliance Protocol
              </span>
              <span className="rounded bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Direct Entry
              </span>
            </div>
            <p className="mt-1 text-xs text-amber-900/85 leading-relaxed">
              Direct entries bypass normal department approval queues and are immediately valid for security gate processing. Each pass is tagged as <strong className="font-semibold text-amber-950">“Direct Entry”</strong> in audit reports and registers.
            </p>
          </div>
        </div>
      </div>

      {/* Creation Hub: Clean Quick Launch Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Create Direct Gate Pass
            </h2>
            <p className="text-xs text-slate-500">
              Select movement type to initiate an instant expedited pass
            </p>
          </div>
          <Zap className="h-5 w-5 text-brand-600" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {TYPES.map(({ type, title, desc, Icon, lightBg }) => (
            <button
              key={type}
              type="button"
              onClick={() => navigate(`/passes/${type}/new?direct=1`)}
              className={`group relative flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 text-left transition-all hover:shadow-xs active:scale-[0.98] ${lightBg}`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-700 group-hover:bg-brand-50 group-hover:text-brand-600 transition-colors">
                    <Icon size={20} />
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 group-hover:text-brand-600 transition-colors flex items-center">
                    New <ArrowUpRight size={12} className="ml-0.5" />
                  </span>
                </div>
                <div className="font-bold text-slate-900 text-sm group-hover:text-brand-700 transition-colors">
                  {title}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                  {desc}
                </div>
              </div>

              <div className="mt-4 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-medium text-slate-400 group-hover:text-brand-600">
                <span>Direct Entry</span>
                <span className="font-mono text-[10px]">Instant</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 2-Column Responsive Section: Recent Direct Entries & Audit Log of Deleted Passes */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Card: Recent Direct Entries */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-4">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-bold text-slate-900">Recent Direct Entries</h3>
            </div>
            <span className="rounded-md bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700 border border-brand-200">
              {directCount} Recorded
            </span>
          </div>

          <div className="flex-1 overflow-x-auto">
            {!direct.data ? (
              <Loading />
            ) : (
              <>
                {/* Mobile Card-Based List View (< sm) */}
                <div className="block sm:hidden divide-y divide-slate-100">
                  {direct.data.data.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-slate-400">
                      No direct entries created yet
                    </div>
                  ) : (
                    direct.data.data.map((p, idx) => (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPassId(p.id)}
                        className={`p-4 active:bg-slate-100 transition cursor-pointer flex flex-col gap-2 ${
                          idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-brand-600">
                            {p.passNo}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200">
                            DIRECT
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 truncate">
                            {p.partyName || '—'}
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {p.typeLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100/80">
                          <span>By: {p.requester?.name || '—'}</span>
                          <span>{fmtDateTime(p.createdAt)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table View (>= sm) */}
                <div className="hidden sm:block">
                  <Table
                    compact
                    rows={direct.data.data}
                    empty="No direct entries created yet"
                    onRowClick={(p) => setSelectedPassId(p.id)}
                    columns={[
                      {
                        key: 'passNo',
                        label: 'Pass No.',
                        render: (p) => (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedPassId(p.id)
                            }}
                            className="font-mono text-xs font-bold text-brand-600 hover:text-brand-800 hover:underline cursor-pointer text-left whitespace-nowrap"
                          >
                            {p.passNo}
                          </button>
                        ),
                      },
                      {
                        key: 'party',
                        label: 'Party / Description',
                        render: (p) => (
                          <div className="max-w-[140px] truncate leading-tight">
                            <span className="font-medium text-slate-900 text-xs">{p.partyName || '—'}</span>
                            <div className="text-[10px] text-slate-400">{p.typeLabel}</div>
                          </div>
                        )
                      },
                      {
                        key: 'requester',
                        label: 'Created by',
                        render: (p) => (
                          <span className="text-xs text-slate-700 whitespace-nowrap">{p.requester?.name || '—'}</span>
                        )
                      },
                      {
                        key: 'createdAt',
                        label: 'Date / Time',
                        render: (p) => (
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">{fmtDateTime(p.createdAt)}</span>
                        )
                      },
                      {
                        key: 'tag',
                        label: 'Status',
                        render: (p) => (
                          <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200">
                            DIRECT
                          </span>
                        )
                      },
                    ]}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Card: Audit Log of Deleted Passes */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-4">
            <div className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">Soft-Deleted Passes (Audit Trail)</h3>
            </div>
            <span className="rounded-md bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200">
              {deletedCount} Voided
            </span>
          </div>

          <div className="flex-1 overflow-x-auto">
            {!deleted.data ? (
              <Loading />
            ) : (
              <>
                {/* Mobile Card-Based List View (< sm) */}
                <div className="block sm:hidden divide-y divide-slate-100">
                  {deleted.data.data.length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-slate-400">
                      No deleted passes in audit log
                    </div>
                  ) : (
                    deleted.data.data.map((p, idx) => (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPassId(p.id)}
                        className={`p-4 active:bg-slate-100 transition cursor-pointer flex flex-col gap-2 ${
                          idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-rose-600">
                            {p.passNo}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                            VOID
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 font-medium bg-rose-50/40 rounded-lg p-2 border border-rose-100">
                          <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">Audit Reason:</span>
                          <span className="line-clamp-2">{p.deleteReason || '—'}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100/80">
                          <span>Deleted:</span>
                          <span>{fmtDateTime(p.deletedAt)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table View (>= sm) */}
                <div className="hidden sm:block">
                  <Table
                    compact
                    rows={deleted.data.data}
                    empty="No deleted passes in audit log"
                    onRowClick={(p) => setSelectedPassId(p.id)}
                    columns={[
                      {
                        key: 'passNo',
                        label: 'Pass No.',
                        render: (p) => (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedPassId(p.id)
                            }}
                            className="font-mono text-xs font-bold text-rose-600 hover:text-rose-800 hover:underline cursor-pointer text-left whitespace-nowrap"
                          >
                            {p.passNo}
                          </button>
                        ),
                      },
                      {
                        key: 'deletedAt',
                        label: 'Deleted At',
                        render: (p) => (
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">{fmtDateTime(p.deletedAt)}</span>
                        )
                      },
                      {
                        key: 'deleteReason',
                        label: 'Mandatory Audit Reason',
                        render: (p) => (
                          <div className="max-w-[200px] truncate text-xs text-slate-700 font-medium" title={p.deleteReason}>
                            {p.deleteReason || '—'}
                          </div>
                        )
                      },
                      {
                        key: 'tag',
                        label: 'Status',
                        render: () => (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                            VOID
                          </span>
                        )
                      }
                    ]}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Modal for Instant Pass Preview */}
      <PassDetailModal
        passId={selectedPassId}
        open={!!selectedPassId}
        onClose={() => setSelectedPassId(null)}
        onChanged={() => {
          direct.reload()
          deleted.reload()
        }}
      />
    </div>
  )
}
