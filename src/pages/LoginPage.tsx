import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { loadProfile, useAuth } from '../lib/auth'
import { btnPrimary, input } from '../styles/ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function friendly(message: string, status?: number) {
  if (!navigator.onLine) return "You're offline. Signing in needs an internet connection."
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first. Check your inbox for the link we sent.'
  if (/invalid login credentials/i.test(message)) return 'Email or password is incorrect.'
  return 'Could not sign in. Please try again.'
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const { role } = useAuth()
  const nav = useNavigate()

  // Already signed in: go straight to the right place.
  useEffect(() => { if (role !== 'guest') nav(role === 'admin' || role === 'staff' ? '/admin' : '/', { replace: true }) }, [role, nav])

  const validate = () => {
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Enter your email address.'
    else if (!EMAIL.test(email.trim())) next.email = 'Enter a valid email address, like you@example.com.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error || !data.user) { setBusy(false); return setErrors({ form: friendly(error?.message ?? '', error?.status) }) }

    const profile = await loadProfile(data.user.id)
    setBusy(false)
    if (!profile) { await supabase.auth.signOut(); return setErrors({ form: 'Signed in, but no account profile was found. Please contact the distributor.' }) }
    if (profile.status === 'blocked') { await supabase.auth.signOut(); return setErrors({ form: 'This account has been blocked. Please contact the distributor.' }) }
    nav(profile.role === 'admin' || profile.role === 'staff' ? '/admin' : '/', { replace: true }) // dealer -> catalogue, admin or staff -> inbox
  }

  const fieldClass = (bad?: string) => `${input} mt-1 ${bad ? 'border-[#b3261e]' : ''}`

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F3F4F2] px-4 text-[#1F2A33]">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-sm md:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-[#2F4858]">PartsBook</h1>
          <p className="mt-1 text-sm text-[#4b5963]">Sign in</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium">Email address</label>
            <input id="email" type="email" autoComplete="email" placeholder="you@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined}
              className={fieldClass(errors.email)} />
            {errors.email && <p id="email-error" className="mt-1 text-sm text-[#b3261e]">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium">Password</label>
            <div className="relative mt-1">
              <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined}
                className={`${input} pr-12 ${errors.password ? 'border-[#b3261e]' : ''}`} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-[#4b5963]">
                {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            </div>
            {errors.password && <p id="password-error" className="mt-1 text-sm text-[#b3261e]">{errors.password}</p>}
          </div>

          {errors.form && <p role="alert" className="text-sm text-[#b3261e]">{errors.form}</p>}

          <button type="submit" disabled={busy} className={`${btnPrimary} w-full disabled:opacity-60`}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm">
          New dealer? <Link to="/register" className="font-semibold underline">Register your shop</Link>
        </p>
        <p className="mt-2 text-center text-sm"><Link to="/" className="underline">Back to catalogue</Link></p>
      </div>
    </div>
  )
}