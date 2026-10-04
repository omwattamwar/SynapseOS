"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, Radio, Map, BarChart3, Users, LogOut } from "lucide-react"
import { auth } from "@/lib/firebase"
import { signOut } from "firebase/auth"

const navigation = [
  { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Live Complaints", href: "/admin/complaints", icon: Radio },
  { name: "Digital Twin", href: "/admin/digital-twin", icon: Map },
  { name: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { name: "Department Performance", href: "/admin/departments", icon: Users },
]

import { logout } from "@/app/login/actions"

export function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const handleLogout = async () => {
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  return (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="flex h-16 shrink-0 items-center px-6 border-b border-indigo-500/20">
        <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">Admin Portal</span>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4 flex flex-col justify-between">
        <div className="space-y-1">
          {navigation.map((item) => {
            const isActive = pathname === item.href || pathname?.startsWith(item.href + '/')
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`
                  group flex items-center rounded-md px-3 py-2 text-sm font-medium
                  ${isActive 
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-slate-700 dark:text-indigo-400' 
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                  }
                `}
              >
                <item.icon
                  className={`
                    mr-3 h-5 w-5 shrink-0
                    ${isActive ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-400 group-hover:text-slate-500 dark:group-hover:text-slate-300'}
                  `}
                  aria-hidden="true"
                />
                {item.name}
              </Link>
            )
          })}
        </div>
        
        <div>
          <button
            onClick={handleLogout}
            className="w-full group flex items-center rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 dark:text-slate-300 dark:hover:bg-red-900/30 dark:hover:text-red-400"
          >
            <LogOut
              className="mr-3 h-5 w-5 shrink-0 text-slate-400 group-hover:text-red-600 dark:group-hover:text-red-400"
              aria-hidden="true"
            />
            Logout
          </button>
        </div>
      </nav>
    </div>
  )
}

