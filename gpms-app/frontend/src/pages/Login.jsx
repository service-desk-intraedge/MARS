import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { QrCode } from 'lucide-react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Button, Field, Input, Modal } from '../components/ui.jsx'

function Brand({ light = false }) {
  return (
    <div>
      <img src={light ? '/mars-logo-white.svg' : '/mars-logo.svg'} alt="MARS" className="h-9 w-auto" />
      <div className={`mt-2 text-[11px] font-semibold tracking-wider ${light ? 'text-white/90' : 'text-[#0000A0]/80'}`}>
        GATE PASS MANAGEMENT SYSTEM
      </div>
    </div>
  )
}

function Shell({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left full-bleed neumorphic 3D gate illustration: text sits in the upper negative space seamlessly matching the right form surface. */}
      <div className="relative hidden flex-col justify-start overflow-hidden bg-[#e9eef5] p-10 text-slate-900 lg:flex xl:p-12">
        <img
          src="/login-bg.jpg"
          alt="MARS Gate Entry"
          className="absolute inset-0 h-full w-full object-cover object-bottom"
        />
        {/* Soft top fade matching the #e9eef5 surface for crisp contrast on the MARS logo and headline. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#e9eef5]/90 via-[#e9eef5]/55 via-35% to-transparent to-55%"
        />
        <div className="relative z-10 max-w-lg">
          <Brand />
          <h1 className="mt-6 text-[30px] leading-[1.18] font-bold text-[#0f172a] xl:text-[34px]">
            Secure, seamless gate operations from entry to exit.
          </h1>
          <p className="mt-3 max-w-[440px] text-[14px] leading-relaxed text-slate-700">
            One platform for security officers, plant employees, vendors and visitors to manage gate passes, approvals and weighbridge operations.
          </p>
        </div>
      </div>
      <div className="neo-surface flex items-center justify-center p-6 sm:p-10">
        <div className="neo-card w-full max-w-md p-7 sm:p-9">
          <div className="mb-6 lg:hidden">
            <img src="/mars-logo.svg" alt="MARS" className="h-8 w-auto" />
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

export default function Login() {
  const { login, toast } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [f, setF] = useState({ email: '', password: '', remember: false })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState(null)
  const [reg, setReg] = useState({ name: '', email: '', password: '', confirm: '', department: '' })
  const [regErrors, setRegErrors] = useState({})
  const [forgotEmail, setForgotEmail] = useState('')

  const signIn = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(f.email.trim(), f.password, f.remember)
      navigate(location.state?.from || '/', { replace: true })
    } catch (err) {
      setError(err.status === 400 ? 'Enter a valid email and password.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  const register = async () => {
    if (reg.password !== reg.confirm) return setRegErrors({ confirm: 'Passwords do not match' })
    try {
      const res = await api.post('/auth/register', { name: reg.name, email: reg.email, password: reg.password, department: reg.department || null })
      setModal(null)
      toast(res.message)
    } catch (err) {
      setRegErrors(err.fields)
      if (!Object.keys(err.fields).length) toast(err.message, 'error')
    }
  }

  const forgot = async () => {
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail })
      setModal(null)
      toast(res.message)
    } catch (err) {
      toast(err.fields.email || err.message, 'error')
    }
  }

  return (
    <Shell>
      <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
      <p className="mt-1 text-sm text-slate-500">Sign in to your MARS GPMS account to continue.</p>
      <form onSubmit={signIn} className="mt-6 space-y-5">
        <Field label="Work email" required>
          <Input type="email" autoComplete="username" className="neo-input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Password" required>
          <Input type="password" autoComplete="current-password" className="neo-input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
            <input type="checkbox" className="h-4 w-4 rounded accent-brand-600" checked={f.remember} onChange={(e) => setF({ ...f, remember: e.target.checked })} /> Keep me signed in for 30 days
          </label>
          <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => setModal('forgot')}>Forgot password?</button>
        </div>
        {error && <div className="rounded-xl bg-rose-50/90 px-3.5 py-2.5 text-sm text-rose-700 shadow-inner">{error}</div>}
        <Button className="neo-btn-primary w-full py-3" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <div className="h-px flex-1 bg-slate-300/70" />
        <span>OR CONTINUE WITH</span>
        <div className="h-px flex-1 bg-slate-300/70" />
      </div>
      <Button tone="secondary" className="neo-btn-secondary w-full py-2.5" onClick={() => window.location.href = '/api/v1/auth/microsoft'}>
        Sign in with MARS Microsoft SSO
      </Button>
      <div className="mt-5 flex justify-between text-sm">
        <button className="font-medium text-brand-600 hover:underline" onClick={() => { setRegErrors({}); setModal('register') }}>New user? Register</button>
        <Link to="/visitor-pass" className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"><QrCode size={14} /> Visitor? Apply for gate pass</Link>
      </div>

      <Modal open={modal === 'forgot'} title="Reset password" onClose={() => setModal(null)} footer={<Button onClick={forgot}>Send reset link</Button>}>
        <Field label="Registered email" required><Input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} /></Field>
      </Modal>

      <Modal open={modal === 'register'} title="New registration" onClose={() => setModal(null)} footer={<Button onClick={register}>Register</Button>}>
        <div className="space-y-3">
          <Field label="Full name" required error={regErrors.name}><Input value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} /></Field>
          <Field label="Work email" required error={regErrors.email}><Input type="email" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} /></Field>
          <Field label="Department" error={regErrors.department}><Input value={reg.department} onChange={(e) => setReg({ ...reg, department: e.target.value })} /></Field>
          <Field label="Password" required error={regErrors.password} hint="8+ characters with letters and numbers"><Input type="password" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} /></Field>
          <Field label="Confirm password" required error={regErrors.confirm}><Input type="password" value={reg.confirm} onChange={(e) => setReg({ ...reg, confirm: e.target.value })} /></Field>
          <p className="text-xs text-slate-500">New accounts are End Users and must be activated by a Super Admin.</p>
        </div>
      </Modal>
    </Shell>
  )
}

export function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { toast } = useAuth()
  const [pw, setPw] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})

  const submit = async (e) => {
    e.preventDefault()
    if (pw.password !== pw.confirm) return setErrors({ confirm: 'Passwords do not match' })
    try {
      const res = await api.post('/auth/reset-password', { token: params.get('token'), password: pw.password })
      toast(res.message)
      navigate('/login')
    } catch (err) {
      setErrors(err.fields)
      if (!err.fields.password) toast(err.message, 'error')
    }
  }

  return (
    <Shell>
      <h2 className="text-2xl font-bold text-slate-900">Set your password</h2>
      <p className="mt-1 text-sm text-slate-500">Choose a password with at least 8 characters, including letters and numbers.</p>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <Field label="New password" required error={errors.password}><Input type="password" autoComplete="new-password" className="neo-input" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>
        <Field label="Confirm password" required error={errors.confirm}><Input type="password" autoComplete="new-password" className="neo-input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
        <Button type="submit" className="neo-btn-primary w-full py-3">Save password</Button>
      </form>
    </Shell>
  )
}
