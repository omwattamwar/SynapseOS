"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, PlusCircle, FileText, Map as MapIcon, User, Activity, LogOut } from "lucide-react"
import { useEffect, useState } from "react"
import { db, auth } from "@/lib/firebase"
import { doc, getDoc } from "firebase/firestore"
import { signOut } from "firebase/auth"

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Raise Complaint", href: "/dashboard/raise-complaint", icon: PlusCircle },
  { name: "My Complaints", href: "/dashboard/complaints", icon: FileText },
  { name: "Campus Map", href: "/dashboard/campus-map", icon: MapIcon },
  { name: "Campus Health", href: "/dashboard/campus-health", icon: Activity },
  { name: "Profile", href: "/dashboard/profile", icon: User },
]

import { logout } from "@/app/login/actions"

export function StudentSidebar({ uid }: { uid?: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name?: string; role?: string } | null>(null)

  useEffect(() => {
    async function loadData() {
      if (!uid) return
      
      const pDoc = await getDoc(doc(db, 'profiles', uid))
      if (pDoc.exists()) {
        setProfile(pDoc.data() as any)
      }
    }
    loadData()
  }, [uid])

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  const getInitials = (name?: string) => {
    return name?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U'
  }

  return (
    <div className="hidden md:flex h-full w-[260px] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shrink-0">
      
      {/* TOP SECTION: Logo Area */}
      <Link href="/dashboard" className="flex shrink-0 flex-col justify-center border-b border-slate-200 dark:border-slate-800 p-6 hover:opacity-90 transition-opacity">
        <div className="flex items-center gap-3">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white">
            <Activity className="h-4 w-4" />
          </div>
          <span className="text-[18px] font-semibold text-slate-900 dark:text-white leading-none">SynapseOS</span>
        </div>
        <div className="mt-1 ml-9">
          <span className="text-[12px] text-slate-500 dark:text-slate-400">Campus Intelligence</span>
        </div>
      </Link>

      {/* MIDDLE SECTION: Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-4">
        {navigation.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(item.href + '/'))
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`
                relative flex items-center gap-[12px] rounded-[8px] px-[12px] py-[10px] text-[14px] font-medium h-[40px] transition-colors
                ${isActive 
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400' 
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-50'
                }
              `}
            >
              {isActive && (
                <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-blue-600 rounded-l-[8px]" />
              )}
              <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              {item.name}
            </Link>
          )
        })}
      </nav>

      {/* BOTTOM SECTION: User Profile */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 p-4">
        <div className="flex items-center gap-3 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors group">
          <Link href="/dashboard/profile" className="flex flex-1 items-center gap-3 overflow-hidden">
            <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-blue-600 text-white font-bold text-sm">
              {getInitials(profile?.full_name)}
            </div>
            <div className="flex flex-1 flex-col overflow-hidden">
              <span className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">
                {profile?.full_name || 'Loading...'}
              </span>
              <span className="truncate text-[12px] text-slate-500 dark:text-slate-400 capitalize">
                {(profile as any)?.userType || profile?.role?.toLowerCase() || 'Student'}
              </span>
            </div>
          </Link>
          <button 
            onClick={handleLogout}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white transition-colors"
            title="Log out"
          >
            <LogOut className="h-[16px] w-[16px]" />
          </button>
        </div>
      </div>
      
    </div>
  )
}


