"use client"

import { useEffect, useState, useRef } from "react"
import { Moon, Sun, LogOut, Bell, Building, User } from "lucide-react"
import { useTheme } from "next-themes"
import { db, auth } from "@/lib/firebase"
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore"
import { signOut } from "firebase/auth"
import { useRouter } from "next/navigation"

import { logout } from "@/app/login/actions"

export function StaffTopBar({ uid, staffRole }: { uid?: string, staffRole?: string }) {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [escalations, setEscalations] = useState(0)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    async function loadData() {
      if (uid) {
        const pDoc = await getDoc(doc(db, 'profiles', uid))
        if (pDoc.exists()) setProfile(pDoc.data())
      }

      if (staffRole === 'admin' || staffRole === 'super_admin') {
        const q = query(collection(db, 'complaints'), where('status', '==', 'escalated'))
        const cSnap = await getDocs(q)
        setEscalations(cSnap.size)
      }
    }
    loadData()
  }, [uid, staffRole])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleLogout = async () => {
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  // Determine badge styling based on role
  let badgeColor = "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  let displayRole = "Staff Member";
  
  if (staffRole === 'maintenance') {
    badgeColor = "text-amber-600 dark:text-amber-400";
    displayRole = "Maintenance Staff";
  } else if (staffRole === 'admin') {
    badgeColor = "text-blue-600 dark:text-blue-400";
    displayRole = "Administrator";
  } else if (staffRole === 'super_admin') {
    badgeColor = "text-purple-600 dark:text-purple-400";
    displayRole = "Institution Head";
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

        <div className="border-l border-slate-200 dark:border-slate-700 pl-6 relative" ref={dropdownRef}>
          <button 
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-3 focus:outline-none group transition-transform hover:scale-105 active:scale-95"
          >
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-slate-900 dark:text-white leading-none group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {profile?.full_name || 'Staff Member'}
              </div>
              <div className={`text-xs font-medium mt-1 ${badgeColor}`}>{displayRole}</div>
            </div>
            <div className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-sm font-bold shadow-sm ring-2 ring-transparent group-hover:ring-blue-500/50 transition-all">
              {profile?.full_name ? profile.full_name.substring(0,2).toUpperCase() : <User className="h-4 w-4" />}
            </div>
          </button>
          
          {dropdownOpen && (
            <div className="absolute right-0 mt-3 w-56 rounded-md shadow-lg bg-white dark:bg-slate-800 ring-1 ring-black ring-opacity-5 border border-slate-200 dark:border-slate-700 focus:outline-none z-50 overflow-hidden">
              <div className="py-1">
                <button
                  onClick={() => { setDropdownOpen(false); router.push('/staff/profile'); }}
                  className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  View Profile
                </button>
                <button
                  onClick={() => { setDropdownOpen(false); router.push('/staff/profile#security'); }}
                  className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  Account Settings
                </button>
                <button
                  onClick={() => { setDropdownOpen(false); router.push('/'); }}
                  className="block w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  SynapseOS Home
                </button>
                <div className="border-t border-slate-200 dark:border-slate-700 my-1"></div>
                <button
                  onClick={handleLogout}
                  className="block w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

