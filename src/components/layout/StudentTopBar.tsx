"use client"

import { Activity, Bell, LogOut, PanelLeft, Settings, User } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { db } from "@/lib/firebase"
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"
import { usePathname } from "next/navigation"
import { useEffect, useState, useRef } from "react"
import Link from "next/link"
import { clientLogout } from "@/lib/client-auth"

interface StudentNotificationItem {
  id: string;
  category?: string;
  status?: string;
  updated_at?: string;
}

export function StudentTopBar({ uid }: { uid?: string }) {
  const pathname = usePathname()
  const [notificationCount, setNotificationCount] = useState(0)
  const [initials, setInitials] = useState<string>("U")
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  
  const [showNotifications, setShowNotifications] = useState(false)
  const [notifications, setNotifications] = useState<StudentNotificationItem[]>([])
  const [showProfileMenu, setShowProfileMenu] = useState(false)

  const [userRoleTitle, setUserRoleTitle] = useState<string>("Student")
  const profileRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    async function loadData() {
      if (!uid) return

      const pDoc = await getDoc(doc(db, 'profiles', uid))
      const profile = pDoc.exists() ? pDoc.data() : null
      
      if (profile) {
        if (profile.avatar_url) setAvatarUrl(profile.avatar_url)
        if (profile.full_name) {
          setInitials(profile.full_name.substring(0, 2).toUpperCase())
        }
        if (profile.userType === 'faculty' || profile.role?.toLowerCase() === 'faculty') {
          setUserRoleTitle("Faculty")
        }
      }

      const q = query(
        collection(db, 'complaints'),
        where('user_id', '==', uid)
      )
      const cSnap = await getDocs(q)
      const allDocs: StudentNotificationItem[] = cSnap.docs.map(d => ({
        id: d.id,
        ...(d.data() as Omit<StudentNotificationItem, "id">),
      }))
      const filtered = allDocs.filter(d => ['assigned', 'in_progress', 'resolved'].includes(d.status || ''))
      filtered.sort((a, b) => {
        const aTime = a.updated_at ? new Date(a.updated_at).getTime() : 0
        const bTime = b.updated_at ? new Date(b.updated_at).getTime() : 0
        return bTime - aTime
      })
      const complaintsData = filtered.slice(0, 5)
      
      if (complaintsData) {
        setNotifications(complaintsData)
        setNotificationCount(complaintsData.length)
      }
    }
    loadData()
  }, [uid])

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false)
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleLogout = async () => {
    await clientLogout()
  }

  // Generate breadcrumb
  const breadcrumb = pathname === '/dashboard' || pathname === '/dashboard/dashboard' ? `${userRoleTitle} / Dashboard`
                   : pathname === '/dashboard/raise-complaint' ? `${userRoleTitle} / Raise Complaint`
                   : pathname === '/dashboard/complaints' ? `${userRoleTitle} / My Complaints`
                   : pathname?.startsWith('/dashboard/complaints/') ? `${userRoleTitle} / Complaint Details`
                   : pathname === '/dashboard/campus-map' ? `${userRoleTitle} / Campus Map`
                   : pathname === '/dashboard/campus-health' ? `${userRoleTitle} / Campus Health`
                   : pathname === '/dashboard/profile' ? `${userRoleTitle} / Profile`
                   : userRoleTitle

  return (
    <div className="flex h-[64px] shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900 sticky top-0 z-30">
      
      {/* LEFT & CENTER-LEFT */}
      <div className="flex items-center gap-4">
        <button className="md:hidden text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-50 transition-colors">
          <PanelLeft className="h-[20px] w-[20px]" />
        </button>
        <span className="hidden sm:block text-[13px] text-slate-500 dark:text-slate-400">
          {breadcrumb}
        </span>
      </div>

      {/* RIGHT */}
      <div className="flex items-center gap-x-4">
        
        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-300 relative transition-colors"
          >
            <Bell className="h-[20px] w-[20px]" aria-hidden="true" />
            {notificationCount > 0 && (
              <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white border-2 border-white dark:border-slate-900">
                {notificationCount}
              </span>
            )}
          </button>
          
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-slate-900 shadow-lg ring-1 ring-slate-200 dark:ring-slate-800 focus:outline-none overflow-hidden z-50">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Updates</h3>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No new notifications</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.map((n) => (
                      <Link key={n.id} href={`/dashboard/complaints/${n.id}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" onClick={() => setShowNotifications(false)}>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{n.category}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Status updated to: {n.status}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        
        <ThemeToggle />

        {/* Profile Menu */}
        <div className="relative" ref={profileRef}>
          <button 
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center justify-center h-[32px] w-[32px] rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 hover:ring-2 hover:ring-blue-500 transition-all focus:outline-none"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-blue-600 flex items-center justify-center text-white text-[13px] font-bold">
                {initials}
              </div>
            )}
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-48 rounded-xl bg-white dark:bg-slate-900 shadow-lg ring-1 ring-slate-200 dark:ring-slate-800 focus:outline-none overflow-hidden z-50 py-1">
              <Link 
                href="/dashboard/profile" 
                onClick={() => setShowProfileMenu(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <User className="mr-2 h-4 w-4" /> Profile
              </Link>
              <Link 
                href="/dashboard/profile" 
                onClick={() => setShowProfileMenu(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Settings className="mr-2 h-4 w-4" /> Settings
              </Link>
              <Link 
                href="/" 
                onClick={() => setShowProfileMenu(false)}
                className="flex items-center px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Activity className="mr-2 h-4 w-4" /> SynapseOS Home
              </Link>
              <div className="h-px bg-slate-200 dark:bg-slate-800 my-1"></div>
              <button 
                onClick={handleLogout}
                className="flex w-full items-center px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <LogOut className="mr-2 h-4 w-4" /> Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


