import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { CircleUser, ClipboardList, House, Inbox, LogIn, Search } from 'lucide-react'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { useUnread } from '../lib/unread'
import UpdatePrompt from '../components/UpdatePrompt'
import OnboardingTour from '../components/OnboardingTour'

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

const tab = ({ isActive }: { isActive: boolean }) =>
  `relative flex min-h-12 flex-1 items-center justify-center gap-3 md:w-full md:flex-none md:justify-start md:rounded-md md:px-4 ${
    isActive ? 'text-[#1F2A33] md:bg-[#e6ebed]' : 'text-[#4b5963] md:hover:bg-[#f0f2f3]'}`
const icon = (active: boolean) => ({ size: 26, strokeWidth: active ? 2.6 : 1.8, 'aria-hidden': true })
const label = 'hidden text-sm font-medium md:inline'

export default function Layout() {
  const { count } = useStore()
  const { total: unread } = useUnread()
  const { role, profile, isStaff, approvedDealer } = useAuth()
  const online = useOnline()
  const signedIn = role !== 'guest'

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F4F2] text-[#1F2A33] md:flex-row">
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-[#c9d0d3] bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:inset-x-auto md:bottom-auto md:top-0 md:h-screen md:w-60 md:shrink-0 md:flex-col md:items-stretch md:gap-1 md:self-start md:border-r md:border-t-0 md:px-3 md:py-6 md:pb-6">
        <div className="mb-4 hidden px-4 md:block">
          <span className="block text-xl font-bold text-[#2F4858]">PartsBook</span>
          {profile?.shopName && <span className="block truncate text-sm text-[#4b5963]">{profile.shopName}</span>}
        </div>

        <NavLink to="/products" aria-label="Search products" className={tab}>
          {({ isActive }) => <><Search {...icon(isActive)} /><span className={label}>Products</span></>}
        </NavLink>
        <NavLink to="/" end aria-label="Home" className={tab}>
          {({ isActive }) => <><House {...icon(isActive)} /><span className={label}>Home</span></>}
        </NavLink>

        {signedIn && (
          <NavLink to="/enquiry" aria-label={`Enquiry, ${count} items${unread > 0 ? `, ${unread} unread messages` : ''}`} className={tab}>
            {({ isActive }) => (
              <>
                <ClipboardList {...icon(isActive)} />
                <span className={label}>Enquiry</span>

                {/* Unread chat messages: green, left side of the icon */}
                {unread > 0 && (
                  <span
                    aria-hidden
                    className="absolute left-[22%] top-1 min-w-5 rounded-full bg-[#2E9E5B] px-1 text-center text-[11px] font-bold text-white md:left-9 md:top-1.5"
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}

                {/* Cart items: unchanged, right side */}
                {count > 0 && <span className="absolute right-[22%] top-1 min-w-5 rounded-full bg-[#F2B705] px-1 text-center text-[11px] font-bold md:right-3 md:top-1/2 md:-translate-y-1/2">{count}</span>}
              </>
            )}
          </NavLink>
        )}

        {isStaff && (
          <NavLink to="/admin" aria-label="Admin dashboard" className={tab}>
            {({ isActive }) => <><Inbox {...icon(isActive)} /><span className={label}>Admin</span></>}
          </NavLink>
        )}

        {signedIn ? (
          <NavLink to="/profile" aria-label="Profile" className={(s) => `${tab(s)} md:mt-auto`}>
            {({ isActive }) => <><CircleUser {...icon(isActive)} /><span className={label}>Profile</span></>}
          </NavLink>
        ) : (
          <NavLink to="/login" aria-label="Dealer login" className={(s) => `${tab(s)} md:mt-auto`}>
            {({ isActive }) => <><LogIn {...icon(isActive)} /><span className={label}>Login</span></>}
          </NavLink>
        )}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {!online && <div role="status" className="bg-[#F2B705] px-4 py-2 text-sm font-medium">You're offline. Showing the saved catalogue.</div>}
        {role === 'dealer' && !approvedDealer && (
          <div role="status" className="bg-[#e6ebed] px-4 py-2 text-sm">Your shop is awaiting approval. Dealer prices and enquiries unlock once it is approved.</div>
        )}
        <main className="mx-auto w-full max-w-5xl flex-1 pb-24 md:pb-10"><Outlet /></main>
      </div>
      <UpdatePrompt />
      <OnboardingTour />
    </div>
  )
}