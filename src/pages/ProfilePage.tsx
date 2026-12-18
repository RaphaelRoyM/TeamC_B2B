import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, Pencil } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { btnGhost, btnPrimary, input } from '../styles/ui'
import { PasswordInput, PasswordChecklist } from '../components/PasswordField'
import { passwordError } from '../lib/password'
import ConfirmDialog from '../components/ConfirmDialog'

const head = { count: 'exact' as const, head: true }
const date = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' })

type Details = {
  name: string; email: string; phone: string | null; created_at: string
  customers: { shop_name: string; gstin: string; approval_status: 'pending' | 'approved' | 'rejected' } | { shop_name: string; gstin: string; approval_status: 'pending' | 'approved' | 'rejected' }[] | null
}
const approvalText = {
  pending: { text: 'Awaiting approval', cls: 'bg-[#F2B705] text-[#1F2A33]' },
  approved: { text: 'Approved', cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  rejected: { text: 'Not approved', cls: 'bg-[#f5d5d1] text-[#b3261e]' },
}

export default function ProfilePage() {
  const { user, role, isStaff, signOut } = useAuth()
  const nav = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [d, setD] = useState<Details | null>(null)
  const [counts, setCounts] = useState<{ all: number; open: number } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmOut, setConfirmOut] = useState(false)
  const [outBusy, setOutBusy] = useState(false)

  // Edit profile
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  // Change password
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwBusy, setPwBusy] = useState(false)
  const [pwError, setPwError] = useState('')

  useEffect(() => {
    if (!user) return
    ;(async () => {
      const [p, all, open] = await Promise.all([
        supabase.from('profiles').select('name, email, phone, created_at, customers(shop_name, gstin, approval_status)').eq('id', user.id).single(),
        supabase.from('enquiries').select('id', head).eq('created_by', user.id),
        supabase.from('enquiries').select('id', head).eq('created_by', user.id).not('status', 'in', '(closed,rejected)'),
      ])
      if (p.error) return setError(navigator.onLine ? 'Could not load your profile. Please try again.' : "You're offline. Connect to the internet to see your profile.")
      setD(p.data as unknown as Details)
      setCounts({ all: all.count ?? 0, open: open.count ?? 0 })
    })()
  }, [user])

  const startEdit = () => {
    setForm({ name: d?.name ?? '', phone: d?.phone ?? '' })
    setFormError(''); setNotice(''); setEditing(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !d || isStaff) return // admin/staff can't edit contact details
    const name = form.name.trim()
    const phone = form.phone.trim()
    if (!name) return setFormError('Name is required.')
    if (phone && !/^\+?[0-9\s-]{10,15}$/.test(phone)) return setFormError('Enter a valid phone number (10 to 15 digits).')
    if (!navigator.onLine) return setFormError("You're offline. Connect to the internet to save changes.")
    setSaving(true); setFormError('')
    const { error: err } = await supabase.from('profiles').update({ name, phone: phone || null }).eq('id', user.id)
    setSaving(false)
    if (err) return setFormError('Could not save your changes. Please try again.')
    setD({ ...d, name, phone: phone || null })
    setEditing(false); setNotice('Profile updated.')
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (!isStaff) return // only admin/staff may change password
    const email = user?.email ?? d?.email
    if (!email) return
    const pwProblem = passwordError(pw.next)
    if (pwProblem) return setPwError(pwProblem)
    if (!navigator.onLine) return setPwError("You're offline. Connect to the internet to change your password.")
    setPwBusy(true); setPwError('')
    // Confirm the current password before changing it
    const { error: checkErr } = await supabase.auth.signInWithPassword({ email, password: pw.current })
    if (checkErr) { setPwBusy(false); return setPwError('Your current password is incorrect.') }
    const { error: err } = await supabase.auth.updateUser({ password: pw.next })
    setPwBusy(false)
    if (err) return setPwError(err.message || 'Could not change your password. Please try again.')
    setPw({ current: '', next: '', confirm: '' })
    setPwOpen(false); setNotice('Password changed.')
  }

  const shop = Array.isArray(d?.customers) ? d?.customers[0] : d?.customers
  const row = (label: string, value: string | null | undefined) => (
    <div className="flex justify-between gap-4 border-b border-[#e6ebed] py-3 last:border-0"><dt className="text-[#4b5963]">{label}</dt><dd className="text-right font-medium">{value || '—'}</dd></div>
  )

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4 md:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#2F4858]">Profile</h1>
        <button className={btnGhost} aria-label="Log out" onClick={() => setConfirmOut(true)}>
          <LogOut size={20} aria-hidden /><span className="ml-2 text-sm">Logout</span>
        </button>
      </div>

      <ConfirmDialog
        open={confirmOut} busy={outBusy}
        title="Log out?" message="You will need to sign in again to continue."
        confirmLabel="Log out"
        onCancel={() => setConfirmOut(false)}
        onConfirm={async () => { setOutBusy(true); await signOut(); setOutBusy(false); setConfirmOut(false); nav('/') }}
      />

      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
      {notice && <p role="status" className="rounded-md bg-[#cfe3d6] px-3 py-2 text-sm text-[#1d4d2f]">{notice}</p>}
      {!d && !error && <p>Loading…</p>}

      {d && (
        <>
          {shop && (
            <section className="space-y-1 rounded-md bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold">{shop.shop_name}</h2>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${approvalText[shop.approval_status].cls}`}>{approvalText[shop.approval_status].text}</span>
              </div>
              <dl>{row('GSTIN', shop.gstin)}</dl>
              {shop.approval_status !== 'approved' && <p className="pt-2 text-sm text-[#4b5963]">Dealer prices and enquiries unlock once the distributor approves your shop.</p>}
            </section>
          )}

          {/* Contact: view or edit */}
          <section className="rounded-md bg-white p-4">
            <div className="mb-1 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Contact</h2>
              {!editing && !isStaff && (
                <button type="button" className={btnGhost} onClick={startEdit}>
                  <Pencil size={16} aria-hidden /><span className="ml-2 text-sm">Edit</span>
                </button>
              )}
            </div>

            {!editing ? (
              <dl>{row('Name', d.name)}{row('Email', d.email)}{row('Phone', d.phone)}{row('Member since', date(d.created_at))}</dl>
            ) : (
              <form onSubmit={save} className="space-y-3">
                <label className="block text-sm font-medium">Name
                  <input required maxLength={100} autoComplete="name" className={`${input} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </label>
                <label className="block text-sm font-medium">Phone
                  <input type="tel" autoComplete="tel" className={`${input} mt-1`} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </label>
                <label className="block text-sm font-medium">Email
                  <input readOnly aria-readonly="true" className={`${input} mt-1 cursor-not-allowed bg-[#f1f4f5] text-[#4b5963]`} value={d.email} />
                  <span className="mt-1 block text-xs font-normal text-[#4b5963]">Email can't be changed here.</span>
                </label>
                {formError && <p role="alert" className="text-sm text-[#b3261e]">{formError}</p>}
                <div className="flex gap-2">
                  <button type="submit" className={`${btnPrimary} flex-1 disabled:opacity-60`} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
                  <button type="button" className={`${btnGhost} flex-1`} disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
                </div>
              </form>
            )}
          </section>

          {/* Password (admin/staff only) */}
          {isStaff && (
          <section className="rounded-md bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Password</h2>
              {!pwOpen && (
                <button type="button" className={btnGhost} onClick={() => { setPwOpen(true); setPwError(''); setNotice('') }}>
                  <KeyRound size={16} aria-hidden /><span className="ml-2 text-sm">Change password</span>
                </button>
              )}
            </div>

            {pwOpen && (
              <form onSubmit={changePassword} className="mt-3 space-y-3">
                <label className="block text-sm font-medium">Current password
                  <PasswordInput required autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                </label>
                <label className="block text-sm font-medium">New password
                  <PasswordInput required autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                  <PasswordChecklist value={pw.next} />
                </label>
                <label className="block text-sm font-medium">Confirm new password
                  <PasswordInput required autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
                  {pw.confirm && pw.confirm !== pw.next && (
                    <span className="mt-1 block text-xs font-normal text-[#b3261e]">Passwords do not match.</span>
                  )}
                </label>
                {pwError && <p role="alert" className="text-sm text-[#b3261e]">{pwError}</p>}
                <div className="flex gap-2">
                  <button type="submit" className={`${btnPrimary} flex-1 disabled:opacity-60`} disabled={pwBusy}>{pwBusy ? 'Updating…' : 'Update password'}</button>
                  <button type="button" className={`${btnGhost} flex-1`} disabled={pwBusy}
                    onClick={() => { setPwOpen(false); setPw({ current: '', next: '', confirm: '' }); setPwError('') }}>Cancel</button>
                </div>
              </form>
            )}
          </section>
          )}

          {counts && role === 'dealer' && (
            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-md bg-white p-4"><span className="block text-3xl font-bold">{counts.all}</span><span className="text-sm text-[#4b5963]">Enquiries sent</span></div>
              <div className="rounded-md bg-white p-4"><span className="block text-3xl font-bold">{counts.open}</span><span className="text-sm text-[#4b5963]">Still open</span></div>
            </section>
          )}

          {isStaff && <Link to="/admin" className="inline-block min-h-11 underline">Go to admin dashboard</Link>}
        </>
      )}

      {/* {confirmOpen && (
        <LogoutConfirm
          onConfirm={async () => { await signOut(); nav('/') }}
          onCancel={() => setConfirmOpen(false)}
        />
      )} */}
    </div>
  )
}