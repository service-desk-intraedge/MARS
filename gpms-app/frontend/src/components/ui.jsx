import { Loader2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { TIMELINE_LABELS } from '../constants.js'

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '—'

export function PageHeader({ crumbs = [], title, subtitle, actions }) {
  return (
    <div className="mb-6 sm:mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center text-xs font-medium text-slate-500 uppercase tracking-wider">
          {['GPMS', ...crumbs].map((c, i) => (
            <span key={c} className="flex items-center">
              {i > 0 && <span className="mx-2 text-slate-300">/</span>}
              {c}
            </span>
          ))}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 break-words">{title}</h1>
        {subtitle && <p className="mt-1 sm:mt-2 text-xs sm:text-base text-slate-500 break-words">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '', pad = true }) {
  return (
    <div className={`print-area min-w-0 rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 border-b border-slate-100/80 px-4 py-3 sm:px-6 sm:py-4">
          {title && <div className="min-w-0 text-sm sm:text-base font-semibold tracking-tight text-slate-800 break-words">{title}</div>}
          {actions && <div className="min-w-0 flex-wrap shrink-0">{actions}</div>}
        </div>
      )}
      <div className={pad ? 'p-4 sm:p-6' : ''}>{children}</div>
    </div>
  )
}

const btnTones = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 hover:shadow disabled:bg-brand-600/50',
  secondary: 'bg-white text-slate-700 border border-slate-200 shadow-sm hover:bg-slate-50 hover:border-slate-300',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700 hover:shadow',
  success: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 hover:shadow',
  ghost: 'text-slate-600 hover:bg-slate-100',
}

export function Button({ tone = 'primary', icon: Icon, children, className = '', to, size = 'md', ...props }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${
    size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
  } ${btnTones[tone]} ${className}`
  const inner = (
    <>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} />}
      {children}
    </>
  )
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    )
  return (
    <button className={cls} {...props}>
      {inner}
    </button>
  )
}

const badgeTones = {
  Pending: 'bg-amber-100 text-amber-800 ring-amber-300/50',
  Approved: 'bg-emerald-100 text-emerald-800 ring-emerald-300/50',
  Rejected: 'bg-rose-100 text-rose-800 ring-rose-300/50',
  Deleted: 'bg-slate-100 text-slate-600 ring-slate-300/50',
  Direct: 'bg-violet-100 text-violet-800 ring-violet-300/50',
  Active: 'bg-emerald-100 text-emerald-800 ring-emerald-300/50',
  Inactive: 'bg-slate-100 text-slate-600 ring-slate-300/50',
  info: 'bg-sky-100 text-sky-800 ring-sky-300/50',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-300/50',
}

export function Badge({ children, tone }) {
  const t = badgeTones[tone || children] || badgeTones.neutral
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ring-1 ${t}`}>{children}</span>
}

export function Field({ label, required, hint, error, children, className = '' }) {
  return (
    <label className={`block min-w-0 max-w-full ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label} {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full min-w-0 max-w-full box-border rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 focus:outline-none transition-all read-only:bg-slate-50/50 read-only:text-slate-500 disabled:bg-slate-50/50 disabled:cursor-not-allowed'

export const Input = ({ className = '', ...props }) => <input className={`${inputCls} ${className}`} {...props} />
export const Textarea = ({ className = '', ...props }) => <textarea className={`${inputCls} ${className}`} rows={3} {...props} />
export function Select({ options, placeholder, className = '', ...props }) {
  return (
    <select className={`${inputCls} ${className}`} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  )
}

export function Stat({ label, value, tone = 'text-slate-900', icon: Icon, sub }) {
  return (
    <div className="rounded-2xl border border-white/90 bg-white/85 backdrop-blur-md p-5 shadow-[0_8px_24px_-8px_rgba(30,41,59,0.08)] ring-1 ring-slate-200/60">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
        {label}
        {Icon && <Icon size={16} className="text-slate-400" />}
      </div>
      <div className={`mt-2 text-3xl font-bold ${tone}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </div>
  )
}

export function Table({ columns, rows, empty = 'No records found', onRowClick, rowKey = 'id', compact = false, className = '' }) {
  const padTh = compact ? 'px-3 py-2.5 sm:px-4 sm:py-3' : 'px-3 py-3 sm:px-5 sm:py-3.5'
  const padTd = compact ? 'px-3 py-2 sm:px-4 sm:py-2.5' : 'px-3 py-2.5 sm:px-5 sm:py-3.5'
  return (
    <div className={`w-full overflow-x-auto ${className}`}>
      <table className="w-full text-left text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {columns.map((c) => (
              <th key={c.key} className={`${padTh} ${c.className || ''}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-6 py-12 text-center text-slate-400">
                {empty}
              </td>
            </tr>
          )}
          {rows.map((r, idx) => (
            <tr
              key={r[rowKey]}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`transition-colors ${idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} ${onRowClick ? 'cursor-pointer hover:bg-brand-50/40' : ''}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`${padTd} align-middle ${c.className || ''}`}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Modal({ open, title, onClose, children, footer, wide, hideClose }) {
  if (!open) return null
  return (
    <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4" onClick={onClose}>
      <div className={`flex flex-col max-h-[90vh] w-full rounded-2xl bg-white shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'} overflow-hidden`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-3.5 backdrop-blur-sm">
          <h3 className="font-semibold text-slate-900 pr-2 truncate">{title}</h3>
          {!hideClose && (
            <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition">
              <X size={18} />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer && <div className="sticky bottom-0 z-10 shrink-0 border-t border-slate-100 bg-white/95 px-5 py-3 backdrop-blur-sm">{footer}</div>}
      </div>
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto overflow-y-hidden no-scrollbar border-b border-slate-200">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={`-mb-px border-b-2 px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            value === t.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className={`ml-1.5 sm:ml-2 rounded-full px-2 py-0.5 text-[11px] sm:text-xs ${value === t.value ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-600'}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Timeline({ items }) {
  return (
    <ol className="space-y-3">
      {items.map((t, i) => {
        const bad = ['Rejected', 'Deleted', 'SealMismatch'].includes(t.event)
        const good = ['Approved', 'GateExited', 'GateEntered', 'GateReturned', 'DirectEntry', 'CheckedIn'].includes(t.event)
        return (
          <li key={i} className="flex gap-3">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${bad ? 'bg-rose-500' : good ? 'bg-emerald-500' : 'bg-brand-500'}`} />
            <div className="text-sm">
              <div className="font-medium text-slate-800">
                {TIMELINE_LABELS[t.event] || t.event} <span className="font-normal text-slate-500">by {t.actor}</span>
              </div>
              <div className="text-xs text-slate-400">{fmtDateTime(t.at)}</div>
              {t.remarks && <div className="mt-0.5 text-xs text-slate-600 italic">“{t.remarks}”</div>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
      <Loader2 size={18} className="animate-spin" /> {label}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <Card>
      <div className="py-8 text-center">
        <div className="font-semibold text-slate-800">{error?.status === 404 ? 'Not found' : error?.status === 403 ? 'Access restricted' : 'Could not load data'}</div>
        <p className="mt-1 text-sm text-slate-500">{error?.message}</p>
        {onRetry && error?.status !== 404 && error?.status !== 403 && (
          <Button tone="secondary" className="mt-4" onClick={onRetry}>Try again</Button>
        )}
      </div>
    </Card>
  )
}
