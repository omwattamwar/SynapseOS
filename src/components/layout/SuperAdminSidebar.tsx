"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, BarChart4, BrainCircuit, DollarSign, Download, LogOut } from "lucide-react"
import { auth } from "@/lib/firebase"
import { signOut } from "firebase/auth"

const navigation = [
  { name: "Executive Dashboard", href: "/super-admin/dashboard", icon: LayoutDashboard },
  { name: "Campus Analytics", href: "/super-admin/campus-analytics", icon: BarChart4 },
  { name: "AI Accuracy & Performance", href: "/super-admin/ai-accuracy", icon: BrainCircuit },
  { name: "Cost Reports", href: "/super-admin/costs", icon: DollarSign },
  { name: "Exports", href: "/super-admin/exports", icon: Download },
]

import { logout } from "@/app/login/actions"

export function SuperAdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const handleLogout = async () => {
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  return (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-16 shrink-0 items-center px-6 border-b border-blue-500/20">
        <span className="text-xl font-bold text-blue-600 dark:text-blue-400">Executive Portal</span>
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
                  group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors
                  ${isActive 
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' 
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }
                `}
              >
                <item.icon
                  className={`
                    mr-3 h-5 w-5 shrink-0
                    ${isActive ? 'text-blue-700 dark:text-blue-400' : 'text-slate-400 group-hover:text-slate-500 dark:group-hover:text-slate-300'}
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

