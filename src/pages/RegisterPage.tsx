import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnPrimary, input } from '../styles/ui'

const label = 'block text-sm font-medium'
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

export default function RegisterPage() {
  const [form, setForm] = useState({ shop_name: '', name: '', phone: '', gstin: '', email: '', password: '', confirm: '' })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = (k: keyof typeof form, upper = false) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: upper ? e.target.value.toUpperCase() : e.target.value })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!GSTIN.test(form.gstin)) return setError('Enter a valid 15-character GSTIN, for example 32ABCDE1234F1Z5.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    if (form.password !== form.confirm) return setError('Passwords do not match.')

    setBusy(true)
    const { data, error: err } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { name: form.name.trim(), phone: form.phone.trim(), shop_name: form.shop_name.trim(), gstin: form.gstin },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    setBusy(false)

    if (err) {
      // The database trigger rejects a duplicate GSTIN or email while creating the profile.
      return setError(/database error/i.test(err.message) ? 'This GSTIN or email is already registered to a shop.' : err.message)
    }
    // With email confirmation on, Supabase hides duplicates: no error, but an empty identities list.
    if (data.user?.identities?.length === 0) return setError('This email is already registered to a shop. Sign in instead, or use a different email.')
    setDone(true)
  }

  const shell = (children: ReactNode) => (
    <div className="flex min-h-screen items-center justify-center bg-[#F3F4F2] px-4 py-8 text-[#1F2A33]">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-sm md:p-8">{children}</div>
    </div>
  )

  if (done) return shell(
    <div className="space-y-4 text-center">
      <h1 className="text-2xl font-bold text-[#2F4858]">Check your email</h1>
      <p>We sent a confirmation link to <strong>{form.email}</strong>. Open it to activate the account for <strong>{form.shop_name}</strong>, then sign in. Dealer prices and enquiries unlock once the distributor approves your shop.</p>
      <Link to="/login" className={`${btnPrimary} w-full`}>Go to sign in</Link>
    </div>
  )

  return shell(
    <>
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold text-[#2F4858]">PartsBook</h1>
        <p className="mt-1 text-sm text-[#4b5963]">Register your shop</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className={label}>Shop name
          <input required autoComplete="organization" value={form.shop_name} onChange={set('shop_name')} className={`${input} mt-1`} />
        </label>
        <label className={label}>Contact person
          <input required autoComplete="name" value={form.name} onChange={set('name')} className={`${input} mt-1`} />
        </label>
        <label className={label}>Phone
          <input required type="tel" inputMode="numeric" pattern="[0-9]{10}" title="10-digit mobile number" autoComplete="tel-national" value={form.phone} onChange={set('phone')} className={`${input} mt-1`} />
        </label>
        <label className={label}>GSTIN
          <input required maxLength={15} autoCapitalize="characters" placeholder="32ABCDE1234F1Z5" value={form.gstin} onChange={set('gstin', true)} className={`${input} mt-1 uppercase`} />
        </label>
        <label className={label}>Email address
          <input required type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={set('email')} className={`${input} mt-1`} />
          <span className="mt-1 block text-xs font-normal text-[#4b5963]">One email can register one shop only.</span>
        </label>
        <label className={label}>Password
          <div className="relative mt-1">
            <input required minLength={8} type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} className={`${input} pr-12`} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide passwords' : 'Show passwords'}
              className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-[#4b5963]">
              {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </div>
          <span className="mt-1 block text-xs font-normal text-[#4b5963]">At least 8 characters.</span>
        </label>
        <label className={label}>Confirm password
          <input required type={show ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} className={`${input} mt-1`} />
        </label>

        {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

        <button type="submit" disabled={busy} className={`${btnPrimary} w-full disabled:opacity-60`}>
          {busy ? 'Creating account…' : 'Register'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm">Already registered? <Link to="/login" className="font-semibold underline">Sign in</Link></p>
      <p className="mt-2 text-center text-sm"><Link to="/" className="underline">Back to catalogue</Link></p>
    </>
  )
}