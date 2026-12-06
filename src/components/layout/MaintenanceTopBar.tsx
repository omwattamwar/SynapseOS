"use client"

import { useEffect, useState } from "react"
import { Moon, Sun, LogOut } from "lucide-react"
import { useTheme } from "next-themes"
import { db } from "@/lib/firebase"
import { doc, getDoc, updateDoc } from "firebase/firestore"
import { clientLogout } from "@/lib/client-auth"

interface MaintenanceProfile {
  id: string;
  availability_status?: boolean | string;
  full_name?: string;
}

export function MaintenanceTopBar({ uid }: { uid?: string }) {
  const { theme, setTheme } = useTheme()
  const [profile, setProfile] = useState<MaintenanceProfile | null>(null)
  const [isAvailable, setIsAvailable] = useState(true)

  useEffect(() => {
    async function loadData() {
      if (uid) {
        const pDoc = await getDoc(doc(db, 'profiles', uid))
        if (pDoc.exists()) {
          const p: MaintenanceProfile = { id: pDoc.id, ...(pDoc.data() as Omit<MaintenanceProfile, "id">) }
          setProfile(p)
          setIsAvailable(
            p.availability_status === undefined
              ? true
              : p.availability_status === true || p.availability_status === "available"
          )
        }
      }
    }
    loadData()
  }, [uid])

  const toggleAvailability = async () => {
    if (!profile) return
    const nextBool = !isAvailable
    const newStatus = nextBool ? "available" : "busy"
    setIsAvailable(nextBool) // Optimistic update
    await updateDoc(doc(db, 'profiles', profile.id), { availability_status: newStatus })
  }

  const handleLogout = async () => {
    await clientLogout()
  }

  return (
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 dark:border-slate-700 dark:bg-slate-800 relative z-20">
      <div className="flex-1" />
      <div className="flex items-center gap-x-6">
        
        {/* Availability Toggle */}
        <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-full px-3 py-1.5 shadow-sm bg-slate-50 dark:bg-slate-900 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" onClick={toggleAvailability}>
          <div className={`h-2.5 w-2.5 rounded-full ${isAvailable ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]'}`}></div>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300 select-none">
            {isAvailable ? 'Available' : 'Busy'}
          </span>
        </div>
        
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
            {profile?.full_name || 'Technician'}
          </div>
          <div className="h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600 dark:bg-amber-900/50 dark:text-amber-400 text-sm font-bold">
            {profile?.full_name ? profile.full_name.substring(0,2).toUpperCase() : 'T'}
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

