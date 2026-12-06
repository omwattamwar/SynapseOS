"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Bell, LogOut } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { db } from "@/lib/firebase"
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"
import { clientLogout } from "@/lib/client-auth"

interface TopBarNotification {
  id: string;
  category?: string;
  status?: string;
  updated_at?: string;
}

export function TopBar({ uid }: { uid?: string }) {
  const [notificationCount, setNotificationCount] = useState(0)
  const [initials, setInitials] = useState<string>("U")
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notifications, setNotifications] = useState<TopBarNotification[]>([])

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
      }

      const q = query(
        collection(db, 'complaints'),
        where('user_id', '==', uid)
      )
      const cSnap = await getDocs(q)
      const allDocs: TopBarNotification[] = cSnap.docs.map(d => ({
        id: d.id,
        ...(d.data() as Omit<TopBarNotification, "id">),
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

  const handleLogout = async () => {
    await clientLogout()
  }

  return (
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-700 dark:bg-slate-800 relative z-20">
      <div className="flex-1" />
      <div className="flex items-center gap-x-4">
        
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300 relative"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                {notificationCount}
              </span>
            )}
          </button>
          
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 rounded-md bg-white dark:bg-slate-800 shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none border border-slate-200 dark:border-slate-700">
              <div className="p-3 border-b border-slate-100 dark:border-slate-700">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Updates</h3>
              </div>
              <div className="py-1 max-h-64 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">No new notifications</p>
                ) : (
                  notifications.map((n) => (
                    <Link key={n.id} href={`/dashboard/complaints/${n.id}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700" onClick={() => setShowNotifications(false)}>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{n.category}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Status updated to: {n.status}</p>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
        
        <ThemeToggle />

        {avatarUrl ? (
          <img src={avatarUrl} alt="Avatar" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 dark:bg-blue-900 dark:text-blue-300 text-sm font-bold">
            {initials}
          </div>
        )}

        <button
          onClick={handleLogout}
          type="button"
          className="text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 ml-2"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}


