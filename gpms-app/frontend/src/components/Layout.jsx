import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowDownToLine, ArrowLeftRight, BarChart3, Bell, CheckSquare, ClipboardList, Database, DoorOpen, FileBarChart, FileOutput, FileX, GitBranch, History,
  LayoutDashboard, LogOut, Menu, Scale, Search, ShieldCheck, UserCircle, Users, Zap, Undo2, UserSquare2, Package, Truck, Briefcase, Wrench, Lock
} from 'lucide-react'
import { api, qs, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { ROLE_LABELS } from '../constants.js'
import { fmtDateTime, Modal, Button } from './ui.jsx'

const NAV = [
  { group: 'Main', items: [{ id: 'dashboard', to: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    group: 'Gate Passes',
    items: [
      { id: 'NRGP', to: '/passes/NRGP', label: 'NRGP', icon: FileOutput },
      { id: 'RGP', to: '/passes/RGP', label: 'RGP', icon: Undo2 },
      { id: 'SCRAP', to: '/passes/SCRAP', label: 'Scrap Outward', icon: FileX },
      { id: 'INWARD', to: '/passes/INWARD', label: 'Inward', icon: ArrowDownToLine },
      { id: 'STORE', to: '/passes/STORE', label: 'Store Movement', icon: ArrowLeftRight },
    ],
  },
  { group: 'Approvals', items: [{ id: 'approvals', to: '/approvals', label: 'Pending Approvals', icon: CheckSquare }] },
  {
    group: 'Security',
    items: [
      { id: 'gate', to: '/gate', label: 'Gate Entry / Exit', icon: DoorOpen },
      { id: 'visitors', to: '/visitors', label: 'Visitor Register', icon: UserSquare2 },
      { id: 'gate_registers', to: '/registers', label: 'Registers', icon: DoorOpen },
    ],
  },
  {
    group: 'Store',
    items: [
      { id: 'weighbridge', to: '/weighbridge', label: 'Weighbridge', icon: Scale },
      { id: 'direct', to: '/direct', label: 'Direct Gate Pass', icon: Zap },
      { id: 'reports', to: '/reports', label: 'Reports & Export', icon: FileBarChart },
    ],
  },
  {
    group: 'Master Data',
    items: [
      { id: 'masters', to: '/masters/materials', label: 'Material / Item', icon: Package },
      { id: 'masters', to: '/masters/vendors', label: 'Vendor', icon: Truck },
      { id: 'masters', to: '/masters/contractors', label: 'Contractor', icon: Briefcase },
      { id: 'masters', to: '/masters/sub-contractors', label: 'Sub-Contractor', icon: Users },
      { id: 'masters', to: '/masters/service-vendors', label: 'Service Vendor', icon: Wrench },
    ],
  },
  {
    group: 'Super Admin',
    items: [
      { id: 'users', to: '/users', label: 'User Management', icon: Users },
      { id: 'roles', to: '/roles', label: 'Roles & Permissions', icon: ShieldCheck },
      { id: 'workflows', to: '/workflows', label: 'Approval Workflows', icon: GitBranch },
      { id: 'analytics', to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'audit', to: '/audit', label: 'Audit Log', icon: History },
    ],
  },
]

export default function Layout() {
  const { user, can, logout, toast, activeGate, setActiveGate, refreshUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('gpms_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [bell, setBell] = useState(false)
  const [menu, setMenu] = useState(false)
  const [switchGate, setSwitchGate] = useState(false)
  const { setSearchQuery } = useAuth()
  const [q, setQ] = useState('')
  const notes = useApi('/notifications')

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('gpms_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }

  // Keep setSearchQuery updated when user types
  const handleQueryChange = (val) => {
    setQ(val)
    setSearchQuery(val)
  }

  // Clear search input on navigation to different screen
  useEffect(() => {
    setQ('')
    setSearchQuery('')
  }, [location.pathname, setSearchQuery])

  // Refresh notifications and user permissions on navigation and every minute.
  useEffect(() => {
    notes.reload()
    refreshUser().catch(() => {})
    const t = setInterval(() => {
      notes.reload()
      refreshUser().catch(() => {})
    }, 60_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  const myNotes = notes.data?.data || []
  const unread = notes.data?.unread || 0

  const markAllRead = async () => {
    await api.post('/notifications/read-all')
    notes.reload()
  }

  const openNote = async (n) => {
    setBell(false)
    if (!n.isRead) api.post(`/notifications/${n.id}/read`).then(notes.reload)
    if (n.link) navigate(n.link)
  }

  const getSearchConfig = () => {
    const p = location.pathname
    if (p === '/approvals') {
      return { mode: 'approvals', placeholder: 'Search by pass no, name, vehicle or company…' }
    }
    if (p === '/visitors') return { mode: 'visitors', placeholder: 'Search visitor name, pass no. or phone…' }
    if (p === '/weighbridge') return { mode: 'weighbridge', placeholder: 'Search slip no., vehicle, pass no…' }
    return { mode: 'general', placeholder: 'Search gate pass no. or vehicle no…' }
  }

  const { mode: searchMode, placeholder: searchPlaceholder } = getSearchConfig()

  const search = async (e) => {
    e.preventDefault()
    const term = q.trim()
    if (!term) return
    if (searchMode === 'approvals' || searchMode === 'visitors' || searchMode === 'weighbridge') {
      // Instant live filtering is already active via searchQuery
      return
    }
    try {
      // Default / General search: gate passes
      const { data } = await api.get(`/gate-passes${qs({ q: term, limit: 1, includeDeleted: 'true' })}`)
      if (data.length) {
        navigate(`/pass/${data[0].id}`)
        setQ('')
        setSearchQuery('')
      } else toast(`No gate pass matches “${term}”`, 'info')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const sidebar = (
    <nav className="flex h-full flex-col bg-gradient-to-b from-[#10132e] via-[#13173a] to-[#1a1e4d] text-slate-300">
      <div className="flex flex-col items-start px-5 py-5 border-b border-white/10">
        <img src="/mars-logo-white.svg" alt="MARS" className="h-8 w-auto" />
        <div className="mt-1.5 pl-[2px] text-[10px] tracking-wider font-semibold text-slate-400 uppercase">
          Gate Pass Management System
        </div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4 no-scrollbar">
        {NAV.map((sec) => {
          const items = sec.items.filter((i) => {
            if (i.id === 'approvals' && user?.role !== 'vendor') return true
            if (!can(i.id)) return false
            return true
          })
          if (!items.length) return null
          return (
            <div key={sec.group}>
              <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">{sec.group}</div>
              <div className="space-y-0.5">
                {items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-brand-500/20 text-white font-semibold shadow-xs border border-brand-400/30'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={16} className={`shrink-0 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                        <span className="truncate">{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
        <div>
          <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">Account</div>
          <div className="space-y-0.5">
            <NavLink
              to="/notifications"
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-white/10 text-white font-semibold shadow-xs border border-white/10'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Bell size={16} className={`shrink-0 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  <span className="truncate">Notifications</span>
                </>
              )}
            </NavLink>
            <NavLink
              to="/profile"
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-white/10 text-white font-semibold shadow-xs border border-white/10'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <UserCircle size={16} className={`shrink-0 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  <span className="truncate">My Profile</span>
                </>
              )}
            </NavLink>
          </div>
        </div>
      </div>
    </nav>
  )

  return (
    <div className="relative flex min-h-screen bg-[#eef3ff]">
      {/* Airy architectural glass-ribbon background behind frosted workspace cards */}
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/dashboard-bg.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-white/35 via-transparent to-[#e0e7ff]/30" />
      </div>

      {/* Desktop Sidebar with Collapse Support */}
      <aside
        className={`no-print fixed inset-y-0 left-0 hidden lg:block transition-all duration-300 z-30 shadow-xl shadow-navy-900/10 ${
          collapsed ? '-translate-x-full w-60' : 'translate-x-0 w-60'
        }`}
      >
        {sidebar}
      </aside>

      {/* Mobile Drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" />
          <aside className="relative h-full w-64 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}

      <div
        className={`relative z-10 flex min-w-0 flex-1 flex-col max-w-full transition-all duration-300 ${
          collapsed ? 'lg:pl-0' : 'lg:pl-60'
        }`}
      >
        <header className="no-print sticky top-0 z-40 border-b border-white/80 bg-white/75 backdrop-blur-xl shadow-xs">
          {/* Top Row: Menu Button, Logo, and Profile/Notifications */}
          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
            {/* Universal Menu Button to toggle/collapse sidebar */}
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setOpen(!open)
                } else {
                  toggleSidebar()
                }
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition shadow-2xs cursor-pointer"
              title={collapsed ? 'Open Navigation Menu' : 'Collapse Navigation Menu'}
            >
              <Menu size={16} />
              <span>Menu</span>
            </button>

            {/* Persistent MARS Brand Logo in Header when sidebar is collapsed (or on mobile) */}
            <div className={`items-center gap-2 transition-all ${collapsed ? 'flex' : 'flex lg:hidden'}`}>
              <img
                src="/mars-logo.svg"
                alt="MARS"
                className="h-6 w-auto"
              />
              <span className="hidden sm:inline-block text-[10px] font-bold tracking-wider text-slate-400 uppercase border-l border-slate-200 pl-2">
                Gate Pass Management
              </span>
            </div>

            {/* Desktop Search Bar (Inline in top row on screens >= sm) */}
            {user.role !== 'security' ? (
              <form onSubmit={search} className="relative hidden max-w-sm flex-1 sm:block ml-2">
                <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs focus:border-brand-500 focus:bg-white focus:outline-none"
                />
              </form>
            ) : (
              <div className="hidden sm:flex flex-1 items-center gap-2 ml-2">
                {activeGate && <span className="rounded-full bg-brand-50 px-3 py-1 text-xs text-brand-700 font-semibold">{activeGate} Active</span>}
              </div>
            )}

            {/* Right Profile & Notifications Icons */}
            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <button className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" onClick={() => { setBell(!bell); setMenu(false) }}>
                  <Bell size={18} />
                  {unread > 0 && <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unread}</span>}
                </button>
                {bell && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg z-50">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                      <span className="text-sm font-semibold">Notifications</span>
                      <button className="text-xs text-brand-600 hover:underline" onClick={markAllRead}>Mark all read</button>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {myNotes.length === 0 && <div className="p-6 text-center text-sm text-slate-400">You're all caught up</div>}
                      {myNotes.slice(0, 8).map((n) => (
                        <button key={n.id} onClick={() => openNote(n)} className={`block w-full border-b border-slate-50 px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${n.isRead ? 'text-slate-500' : 'bg-brand-50/50 text-slate-800'}`}>
                          {n.message}
                          <div className="text-xs text-slate-400">{fmtDateTime(n.at)}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="relative">
                <button className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100" onClick={() => { setMenu(!menu); setBell(false) }}>
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                    {user.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                  </div>
                  <div className="hidden text-left leading-tight sm:block">
                    <div className="text-sm font-semibold text-slate-800">{user.name}</div>
                    <div className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</div>
                  </div>
                </button>
                {menu && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-50" onClick={() => setMenu(false)}>
                    <button className="flex w-full items-center gap-2 px-4 py-2 text-sm hover:bg-slate-50" onClick={() => navigate('/profile')}>
                      <UserCircle size={15} /> My Profile
                    </button>
                    {user.role === 'security' && (
                      <button className="flex w-full items-center gap-2 px-4 py-2 text-sm hover:bg-slate-50" onClick={() => { setSwitchGate(true) }}>
                        <DoorOpen size={15} /> Switch Gate
                      </button>
                    )}
                    <button className="flex w-full items-center gap-2 px-4 py-2 text-sm hover:bg-slate-50" onClick={() => { logout(); navigate('/login') }}>
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Search Row: Positioned below top bar on mobile screens (< sm) */}
          {user.role !== 'security' ? (
            <div className="px-4 pb-2.5 pt-0.5 sm:hidden border-t border-slate-100 bg-slate-50/50">
              <form onSubmit={search} className="relative w-full">
                <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  value={q}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-9 text-xs focus:border-brand-500 focus:outline-none shadow-2xs"
                />
              </form>
            </div>
          ) : (
            activeGate && (
              <div className="px-4 pb-2 pt-1 sm:hidden border-t border-slate-100 bg-slate-50/50">
                <span className="rounded-full bg-brand-50 px-3 py-0.5 text-[11px] text-brand-700 font-semibold inline-block">
                  {activeGate} Active
                </span>
              </div>
            )
          )}
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
        <footer className="no-print px-6 pb-4 text-xs text-slate-400">
          <ClipboardList size={12} className="mr-1 inline" /> MARS International India Pvt. Ltd. · Gate Pass Management System
        </footer>
      </div>

      {((user.role === 'security' && !activeGate) || switchGate) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100 flex flex-col">
            <div className="px-8 py-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-slate-800 tracking-tight">Select Security Gate</h2>
                <p className="text-sm text-slate-500 mt-1">Choose your assigned post to continue.</p>
              </div>
              {activeGate && (
                <button onClick={() => setSwitchGate(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              )}
            </div>
            <div className="p-8">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {['Gate 1', 'Gate 2', 'Gate 3'].map((g) => {
                  const allowed = user.gatePermissions?.includes(g)
                  return (
                    <button
                      key={g}
                      disabled={!allowed}
                      onClick={() => { setActiveGate(g); setSwitchGate(false) }}
                      className={`relative group flex flex-col items-center justify-center p-6 rounded-xl border-2 transition-all duration-200 text-left ${allowed ? 'border-slate-200 hover:border-indigo-500 hover:shadow-lg hover:shadow-indigo-100 bg-white cursor-pointer hover:-translate-y-1' : 'border-slate-100 bg-slate-50/50 cursor-not-allowed opacity-75'}`}
                    >
                      <div className={`p-4 rounded-full mb-4 ${allowed ? 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors' : 'bg-slate-100 text-slate-400'}`}>
                        {allowed ? <DoorOpen size={32} strokeWidth={1.5} /> : <Lock size={32} strokeWidth={1.5} />}
                      </div>
                      <h3 className={`text-lg font-semibold ${allowed ? 'text-slate-800' : 'text-slate-500'}`}>{g}</h3>
                      <p className={`text-xs mt-1 text-center font-medium ${allowed ? 'text-indigo-600/0 group-hover:text-indigo-600 transition-colors' : 'text-slate-400'}`}>
                        {allowed ? 'Enter Post →' : 'Unauthorized'}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
            {!activeGate && (
              <div className="px-8 py-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
                <p className="text-xs text-slate-500">Need access? Contact a Super Admin.</p>
                <Button tone="secondary" onClick={logout} icon={LogOut}>Sign out</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
