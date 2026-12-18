import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Inbox, LayoutDashboard, LogOut, Package, Users } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useState } from 'react'
import LogoutConfirm from '../components/LogoutConfirm'

const tab = ({ isActive }: { isActive: boolean }) =>
  `relative flex min-h-12 flex-1 items-center justify-center gap-3 md:w-full md:flex-none md:justify-start md:rounded-md md:px-4 ${
    isActive ? 'text-[#1F2A33] md:bg-[#e6ebed]' : 'text-[#4b5963] md:hover:bg-[#f0f2f3]'}`
const icon = (active: boolean) => ({ size: 26, strokeWidth: active ? 2.6 : 1.8, 'aria-hidden': true })
const label = 'hidden text-sm font-medium md:inline'

export default function AdminLayout() {
  const { role, signOut } = useAuth()
  const nav = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  return (
    <div className="flex min-h-screen flex-col bg-[#F3F4F2] text-[#1F2A33] md:flex-row">
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-[#c9d0d3] bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:inset-x-auto md:bottom-auto md:top-0 md:h-screen md:w-60 md:shrink-0 md:flex-col md:items-stretch md:gap-1 md:self-start md:border-r md:border-t-0 md:px-3 md:py-6 md:pb-6">
        <div className="mb-4 hidden px-4 md:block">
          <span className="block text-xl font-bold text-[#2F4858]">PartsBook</span>
          <span className="block text-sm text-[#4b5963]">{role === 'admin' ? 'Admin' : 'Staff'}</span>
        </div>

        <NavLink to="/admin" end aria-label="Dashboard" className={tab}>
          {({ isActive }) => <><LayoutDashboard {...icon(isActive)} /><span className={label}>Dashboard</span></>}
        </NavLink>
        <NavLink to="/admin/products" end aria-label="Products" className={tab}>
          {({ isActive }) => <><Package {...icon(isActive)} /><span className={label}>Products</span></>}
        </NavLink>
        {/* <NavLink to="/admin/products/new" aria-label="Add product" className={tab}>
          {({ isActive }) => <><PackagePlus {...icon(isActive)} /><span className={label}>Add product</span></>}
        </NavLink> */}
        <NavLink to="/admin/dealers" aria-label="Dealers" className={tab}>
          {({ isActive }) => <><Users {...icon(isActive)} /><span className={label}>Dealers</span></>}
        </NavLink>
        <NavLink to="/admin/enquiries" aria-label="Enquiries" className={tab}>
          {({ isActive }) => <><Inbox {...icon(isActive)} /><span className={label}>Enquiries</span></>}
        </NavLink>

        <div className="hidden md:mt-auto md:block">
        </div>
        <button className={tab({ isActive: false })} aria-label="Log out" onClick={() => setConfirmOpen(true)}>
          <LogOut {...icon(false)} /><span className={label}>Log out</span>
        </button>
      </nav>

      <main className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0"><Outlet /></main>

      {confirmOpen && (
        <LogoutConfirm
          onConfirm={async () => { await signOut(); nav('/login') }}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </div>
  )
}