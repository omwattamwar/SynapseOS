"use client"

import { useEffect, useState } from "react"
import { Moon, Sun, LogOut, Bell, Building } from "lucide-react"
import { useTheme } from "next-themes"
import { db, auth } from "@/lib/firebase"
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"
import { signOut } from "firebase/auth"
import { useRouter } from "next/navigation"

import { logout } from "@/app/login/actions"

export function SuperAdminTopBar({ uid }: { uid?: string }) {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [escalations, setEscalations] = useState(0)

  useEffect(() => {
    async function loadData() {
      if (uid) {
        const pDoc = await getDoc(doc(db, 'profiles', uid))
        if (pDoc.exists()) setProfile(pDoc.data())
      }

      const q = query(collection(db, 'complaints'), where('status', '==', 'escalated'))
      const cSnap = await getDocs(q)
      setEscalations(cSnap.size)
    }
    loadData()
  }, [uid])

  const handleLogout = async () => {
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  return (
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900 relative z-20">
      
      <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
        <Building className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        <span className="font-semibold text-sm hidden sm:block">Synapse University</span>
      </div>

      <div className="flex items-center gap-x-6">
        
        <button type="button" className="relative p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300">
          <span className="sr-only">View notifications</span>
          <Bell className="h-5 w-5" aria-hidden="true" />
          {escalations > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
              {escalations}
            </span>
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
          <div className="text-right hidden sm:block">
            <div className="text-sm font-semibold text-slate-900 dark:text-white leading-none">
              {profile?.full_name || 'Executive'}
            </div>
            <div className="text-xs text-blue-600 dark:text-blue-400 font-medium mt-1">Institution Head</div>
          </div>
          <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 dark:bg-blue-900/50 dark:text-blue-400 text-sm font-bold shadow-sm">
            {profile?.full_name ? profile.full_name.substring(0,2).toUpperCase() : 'EX'}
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

