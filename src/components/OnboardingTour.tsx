import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { btnGhost, btnPrimary } from '../styles/ui'

type Step = { title: string; body: string }

const dealerSteps: Step[] = [
  { title: 'Welcome to PartsBook', body: 'A quick tour will show you around. You can skip it any time.' },
  { title: 'Find products fast', body: 'Browse by category on the Home page, or search by name. You can also scan a barcode to jump straight to a product.' },
  { title: 'Add to enquiry', body: 'Tap "Add to enquiry" on any product, then set quantities in the Enquiry tab. Your price and quantity discounts show once your shop is approved.' },
  { title: 'Send and track', body: 'Submit your enquiry from the Cart, then follow it under "My enquiries". Once it is accepted you can chat with the distributor there.' },
  { title: 'Your profile', body: 'Check your shop approval status and update your name and phone from the Profile page.' },
]

const staffSteps: Step[] = [
  { title: 'Welcome to PartsBook admin', body: 'A quick tour will show you around. You can skip it any time.' },
  { title: 'Dashboard & products', body: 'The Dashboard gives you an overview. Use Products to add and manage the catalogue.' },
  { title: 'Dealers', body: 'Review new dealers here and approve or reject their shops.' },
  { title: 'Enquiries', body: 'Dealer enquiries arrive here. Open one to review and update its status.' },
  { title: 'Profile & password', body: 'Use the Profile icon to change your password.' },
]

const key = (id: string) => `partsbook_tour_done_${id}`
const read = (id: string) => { try { return localStorage.getItem(key(id)) === '1' } catch { return false } }
const write = (id: string) => { try { localStorage.setItem(key(id), '1') } catch { /* ignore */ } }

/** Shows once per user on first login. Skip or Finish both mark it done. */
export default function OnboardingTour() {
  const { user, isStaff } = useAuth()
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setI(0)
    setOpen(!!user && !read(user.id))
  }, [user])

  const steps = isStaff ? staffSteps : dealerSteps
  const close = () => { if (user) write(user.id); setOpen(false) }

  useEffect(() => {
    if (!open) return
    nextRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i])

  if (!open || !user) return null
  const last = i === steps.length - 1
  const s = steps[i]

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 md:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title" className="w-full max-w-md space-y-4 rounded-md bg-white p-5 text-[#1F2A33]">
        <p className="text-xs font-semibold text-[#4b5963]">Step {i + 1} of {steps.length}</p>
        <h2 id="tour-title" className="text-xl font-bold text-[#2F4858]">{s.title}</h2>
        <p className="text-[#4b5963]">{s.body}</p>

        <div className="flex justify-center gap-1.5" aria-hidden>
          {steps.map((_, n) => <span key={n} className={`h-2 w-2 rounded-full ${n === i ? 'bg-[#2F4858]' : 'bg-[#c9d0d3]'}`} />)}
        </div>

        <div className="flex gap-2">
          {last ? null : <button type="button" className={`${btnGhost} flex-1`} onClick={close}>Skip</button>}
          {i > 0 && <button type="button" className={`${btnGhost} flex-1`} onClick={() => setI(i - 1)}>Back</button>}
          <button ref={nextRef} type="button" className={`${btnPrimary} flex-1`} onClick={() => (last ? close() : setI(i + 1))}>
            {last ? 'Get started' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  )
}