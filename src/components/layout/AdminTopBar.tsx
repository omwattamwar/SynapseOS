"use client"

import { useEffect, useState } from "react"
import { Moon, Sun, LogOut, Bell } from "lucide-react"
import { useTheme } from "next-themes"
import { db, auth } from "@/lib/firebase"
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"
import { signOut } from "firebase/auth"
import { useRouter } from "next/navigation"

export function AdminTopBar() {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [notificationCount, setNotificationCount] = useState(0)

  useEffect(() => {
    async function loadData() {
      const match = document.cookie.match(new RegExp('(^| )synapseos-session=([^;]+)'))
      let session = null
      if (match) {
        try { session = JSON.parse(decodeURIComponent(match[2])) } catch(e) {}
      }
      const user = session?.uid ? { id: session.uid } : null
      
      if (user) {
        const pDoc = await getDoc(doc(db, 'profiles', user.id))
        if (pDoc.exists()) setProfile(pDoc.data())
      }

      const q = query(
        collection(db, 'complaints'),
        where('status', 'in', ['open', 'escalated'])
      )
      const cSnap = await getDocs(q)
      setNotificationCount(cSnap.size)
    }
    loadData()
  }, [])

  const handleLogout = async () => {
    document.cookie = "synapseos-session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT"
    try { await signOut(auth) } catch(e) {}
    router.push("/login")
  }

  return (
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-700 dark:bg-slate-800 relative z-20">
      <div className="flex-1" />
      <div className="flex items-center gap-x-6">
        
        <button type="button" className="relative p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300">
          <span className="sr-only">View notifications</span>
          <Bell className="h-5 w-5" aria-hidden="true" />
          {notificationCount > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-800" />
          )}
        </button>
        
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          type="button"
          className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
        >
          {theme === "dark" ? (
            <Sun className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Moon className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-3 border-l border-slate-200 dark:border-slate-700 pl-6">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            {profile?.full_name || 'Administrator'}
          </div>
          <div className="h-8 w-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-400 text-sm font-bold">
            {profile?.full_name ? profile.full_name.substring(0,2).toUpperCase() : 'AD'}
          </div>
        </div>

        <button
          onClick={handleLogout}
          type="button"
          className="text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 ml-2 lg:hidden"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

