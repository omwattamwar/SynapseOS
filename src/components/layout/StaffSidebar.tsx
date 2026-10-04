"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Radio, Map, BarChart3, Users, LogOut, Wrench, Clock, FileText, Brain, ShieldAlert, Download, Settings, MessageSquare, QrCode, User } from "lucide-react"
import { auth } from "@/lib/firebase"
import { signOut } from "firebase/auth"
import { logout } from "@/app/login/actions"

export function StaffSidebar({ role }: { role: string }) {
  const pathname = usePathname()
  const handleLogout = async () => {
    try { await signOut(auth) } catch(e) {}
    await logout()
  }

  let navigation: any[] = []
  
  if (role === "maintenance") {
    navigation = [
      { name: "Dashboard", href: "/staff/dashboard", icon: LayoutDashboard },
      { name: "Assigned Jobs", href: "/staff/jobs", icon: Wrench },
      { name: "Job History", href: "/staff/history", icon: Clock },
    ]
  } else if (role === "admin") {
    navigation = [
      { name: "Dashboard", href: "/staff/dashboard", icon: LayoutDashboard },
      { name: "Live Complaints", href: "/staff/complaints", icon: Radio },
      { name: "Digital Twin", href: "/staff/digital-twin", icon: Map },
      { name: "QR Codes", href: "/staff/qr-codes", icon: QrCode },
      { name: "Admin Chatbot", href: "/staff/chatbot", icon: MessageSquare },
      { name: "Analytics", href: "/staff/analytics", icon: BarChart3 },
      { name: "Departments", href: "/staff/departments", icon: Users },
    ]
  } else if (role === "super_admin") {
    navigation = [
      { name: "Dashboard", href: "/staff/dashboard", icon: LayoutDashboard },
      { name: "Live Complaints", href: "/staff/complaints", icon: Radio },
      { name: "Digital Twin", href: "/staff/digital-twin", icon: Map },
      { name: "QR Codes", href: "/staff/qr-codes", icon: QrCode },
      { name: "Admin Chatbot", href: "/staff/chatbot", icon: MessageSquare },
      { name: "Campus Analytics", href: "/staff/campus-analytics", icon: BarChart3 },
      { name: "AI Accuracy", href: "/staff/ai-accuracy", icon: Brain },
      { name: "Departments", href: "/staff/departments", icon: Users },
      { name: "Cost Reports", href: "/staff/costs", icon: FileText },
      { name: "Exports", href: "/staff/exports", icon: Download },
      { name: "AI Reports", href: "/staff/reports", icon: FileText },
      { name: "Manage Users", href: "/staff/manage-users", icon: Settings },
    ]
  }

  // Always append Profile link
  navigation.push({ name: "Profile", href: "/staff/profile", icon: User })

  let portalName = "Staff Portal";
  let colorClass = "text-indigo-600 dark:text-indigo-400";
  if (role === "maintenance") { portalName = "Maintenance Portal"; colorClass = "text-amber-600 dark:text-amber-400"; }
  if (role === "admin") { portalName = "Admin Portal"; colorClass = "text-blue-600 dark:text-blue-400"; }
  if (role === "super_admin") { portalName = "Super Admin Portal"; colorClass = "text-purple-600 dark:text-purple-400"; }

  return (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <Link href="/staff/dashboard" className="flex h-16 shrink-0 items-center px-6 border-b border-slate-200 dark:border-slate-700 hover:opacity-90 transition-opacity">
        <span className={`text-xl font-bold ${colorClass}`}>{portalName}</span>
      </Link>
      <nav className="flex-1 space-y-1 px-3 py-4 flex flex-col justify-between overflow-y-auto">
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
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-white' 
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                  }
                `}
              >
                <item.icon
                  className={`
                    mr-3 h-5 w-5 shrink-0
                    ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-400 group-hover:text-slate-500 dark:group-hover:text-slate-300'}
                  `}
                  aria-hidden="true"
                />
                {item.name}
              </Link>
            )
          })}
        </div>
        
        <div className="pt-4">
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

