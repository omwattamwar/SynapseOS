import Link from "next/link"
import { cookies } from "next/headers"
import { ThemeToggle } from "@/components/theme-toggle"
import { 
  Brain, 
  ShieldCheck, 
  Map, 
  BarChart3, 
  ArrowRight, 
  Zap, 
  Clock, 
  Building2, 
  Wrench, 
  GraduationCap,
  Activity,
  UserCheck
} from "lucide-react"

const features = [
  {
    icon: Brain,
    title: "AI-Powered Triage",
    description: "Multimodal analysis evaluates complaint photos and text, determines severity, and recommends the appropriate maintenance department.",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  {
    icon: ShieldCheck,
    title: "Automated Verification",
    description: "Technicians upload resolution photos to confirm physical repairs, validating state changes before closing tickets.",
    color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400",
  },
  {
    icon: Map,
    title: "Digital Twin Map",
    description: "Real-time campus spatial hierarchy dynamically tracks room health and building condition scores across campus facilities.",
    color: "bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400",
  },
  {
    icon: Clock,
    title: "SLA Estimation",
    description: "Predictive SLA modeling estimates repair time based on category, severity, and historical building characteristics.",
    color: "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400",
  },
  {
    icon: BarChart3,
    title: "Campus Operations Analytics",
    description: "Command center provides incident aggregation, department work order distribution, and infrastructure reliability metrics.",
    color: "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400",
  },
  {
    icon: Zap,
    title: "Infrastructure Memory",
    description: "Historical incident tracking correlates recurring defects per room to detect chronic hardware degradation early.",
    color: "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-400",
  },
]

export default function LandingPage() {
  const sessionCookie = cookies().get("synapseos-session")?.value
  let session: any = null
  if (sessionCookie) {
    try {
      session = JSON.parse(sessionCookie)
    } catch (e) {}
  }

  const dashboardHref = session?.accountType === "user" ? "/dashboard" : "/staff/dashboard"

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">

      {/* ── TOP NAVIGATION ── */}
      <nav className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2 hover:opacity-90 transition-opacity">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-sm">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">SynapseOS</span>
              <span className="hidden sm:inline-block ml-2 text-xs text-slate-500 dark:text-slate-400 font-normal">Campus Infrastructure Platform</span>
            </div>
          </Link>
          
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/public-dashboard"
              className="hidden md:inline-flex text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
            >
              Public Map
            </Link>

            {session ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 transition-colors"
              >
                <UserCheck className="h-4 w-4" /> Go to Dashboard
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 transition-colors"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div className="absolute inset-0 -z-10 pointer-events-none">
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/4 w-[700px] h-[500px] rounded-full bg-blue-500/10 dark:bg-blue-500/5 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-[400px] h-[400px] rounded-full bg-indigo-500/10 dark:bg-indigo-500/5 blur-3xl" />
        </div>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center rounded-full bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 px-4 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 mb-6 gap-2">
            <Zap className="h-3.5 w-3.5" />
            AI-Driven Infrastructure Intelligence
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            Campus Infrastructure,{" "}
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              Intelligently Managed
            </span>
          </h1>

          <p className="mt-5 text-lg sm:text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
            SynapseOS coordinates campus defect reporting, automated triage, technician dispatching,
            photo repair verification, and living digital twin state reconciliation.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signup?tab=user"
              className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-7 py-3 text-base font-semibold text-white shadow-md hover:bg-blue-500 transition-all hover:shadow-lg"
            >
              Report an Issue <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
            <Link
              href="/signup?tab=staff"
              className="inline-flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-7 py-3 text-base font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all"
            >
              Handle Issues (Staff / Admin)
            </Link>
          </div>
        </div>
      </section>

      {/* ── PORTAL ROLE ACCESS MATRIX ── */}
      <section className="py-16 bg-slate-100/60 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Application Access Portals
            </h2>
            <p className="mt-2 text-slate-500 dark:text-slate-400 text-sm max-w-xl mx-auto">
              Select your role to sign in or create an account for your campus responsibilities.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* PORTAL 1: REPORT AN ISSUE */}
            <div className="rounded-xl bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-blue-900/50 p-7 flex flex-col shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3.5 mb-4">
                <div className="h-12 w-12 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Report an Issue</h3>
                  <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">Student & Faculty Portal</span>
                </div>
              </div>
              
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6 flex-1">
                Submit complaints with photos and location details. Track SLA resolution times, receive automated status updates, and review AI classification results.
              </p>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                <Link
                  href="/login"
                  className="w-full inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
                >
                  Student / Faculty Sign In <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
                <Link
                  href="/signup?tab=user"
                  className="w-full inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  Create Student Account
                </Link>
              </div>
            </div>

            {/* PORTAL 2: HANDLE ISSUES */}
            <div className="rounded-xl bg-white dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-900/50 p-7 flex flex-col shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3.5 mb-4">
                <div className="h-12 w-12 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Wrench className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Handle Issues</h3>
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Maintenance Staff & Administration</span>
                </div>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6 flex-1">
                Access dispatch queues, repair verification, Digital Twin health monitoring, department triage, and campus-wide infrastructure operations.
              </p>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                <Link
                  href="/login"
                  className="w-full inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
                >
                  Staff & Admin Sign In <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/signup?tab=staff&role=maintenance"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-center"
                  >
                    Register as Staff
                  </Link>
                  <Link
                    href="/signup?tab=staff&role=admin"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-center"
                  >
                    Register as Admin
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CORE CAPABILITIES ── */}
      <section className="py-20 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
              Campus Intelligence Architecture
            </h2>
            <p className="mt-3 text-slate-500 dark:text-slate-400 max-w-xl mx-auto text-sm">
              From crowdsourced complaint submission to AI-verified resolution and Digital Twin state updates.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <div
                key={f.title}
                className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 p-6 hover:shadow-md transition-shadow"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-lg ${f.color} mb-4`}>
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">{f.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <Link href="/" className="flex items-center gap-2 hover:opacity-90">
            <div className="h-6 w-6 rounded-md bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center">
              <Activity className="h-3.5 w-3.5 text-white" />
            </div>
            <span className="font-semibold text-slate-700 dark:text-slate-300">SynapseOS</span>
            <span>— Campus Infrastructure Platform</span>
          </Link>
          <div className="flex items-center gap-5 text-xs sm:text-sm">
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">Home</Link>
            <Link href="/public-dashboard" className="text-blue-600 dark:text-blue-400 font-medium hover:underline transition-colors">Public Map</Link>
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white transition-colors">Sign In</Link>
            <Link href="/signup" className="hover:text-slate-900 dark:hover:text-white transition-colors">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
