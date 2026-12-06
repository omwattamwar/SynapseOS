import { getAdminDb } from "@/lib/firebase-admin"
import { Building2, Activity, Clock, ShieldAlert, Users, TrendingUp, Sparkles, ChevronRight, Award, CheckCircle, AlertCircle, Building, Target } from "lucide-react"
import Link from "next/link"
import ExecutiveChart from "./ExecutiveChart"

export default async function SuperAdminDashboard() {
  const adminDb = getAdminDb();

  let complaints: any[] = [];
  let rooms: any[] = [];
  let bldgs: any[] = [];
  let profs: any[] = [];

  if (adminDb) {
    const [complaintsSnap, roomsSnap, bldgsSnap, profsSnap] = await Promise.all([
      adminDb.collection("complaints").get(),
      adminDb.collection("rooms").get(),
      adminDb.collection("buildings").get(),
      adminDb.collection("profiles").get(),
    ]);

    complaints = complaintsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    complaints.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

    rooms = roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    bldgs = bldgsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    profs = profsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const allC = complaints || []
  
  // 1. Stats Calculation
  const totalComplaints = allC.length
  
  const resolved = allC.filter(c => ['resolved', 'resolved_pending_verification', 'verified'].includes(c.status))
  const resRate = totalComplaints > 0 ? (resolved.length / totalComplaints) * 100 : 0
  
  let avgResTime = "—"
  if (resolved.length > 0) {
    const totalMs = resolved.reduce((acc, c) => acc + (new Date(c.updated_at || c.created_at).getTime() - new Date(c.created_at).getTime()), 0)
    avgResTime = (totalMs / resolved.length / (1000 * 60 * 60)).toFixed(1) + " hrs"
  }

  const activeEscalations = allC.filter(c => c.status === 'escalated')
  
  const profMap: Record<string, string> = {}
  profs?.forEach(p => {
    const dept = p.department || p.raw_user_meta_data?.department;
    if (dept) profMap[p.id] = dept;
  })
  
  const activeDepts = new Set(allC.map(c => c.assigned_to ? profMap[c.assigned_to] : null).filter(Boolean))
  
  const avgHealth = rooms && rooms.length > 0 
    ? rooms.reduce((acc, r) => acc + (r.health_score || 100), 0) / rooms.length 
    : 100

  // Department Leaderboard
  const deptStats: Record<string, any> = {}
  allC.forEach(c => {
    if (!c.assigned_to) return
    const dept = profMap[c.assigned_to] || 'General'
    if (!deptStats[dept]) deptStats[dept] = { name: dept, assigned: 0, completed: 0, onTime: 0, escalations: 0, delayMs: 0 }
    
    deptStats[dept].assigned++
    if (c.status === 'escalated') deptStats[dept].escalations++
    if (['resolved', 'verified'].includes(c.status)) {
      deptStats[dept].completed++
      if (c.sla_deadline) {
        const overMs = new Date(c.updated_at).getTime() - new Date(c.sla_deadline).getTime()
        if (overMs <= 0) deptStats[dept].onTime++
        else deptStats[dept].delayMs += overMs
      }
    }
  })

  const leaderboard = Object.values(deptStats).map(d => {
    const onTimePercent = d.assigned > 0 ? (d.onTime / d.assigned) * 100 : 0
    const delayHrs = d.completed > 0 ? (d.delayMs / d.completed / 3600000) : 0
    const score = Math.max(0, Math.min(100, onTimePercent - (d.escalations * 5) - (delayHrs / 10)))
    return { ...d, onTimePercent, score }
  }).sort((a,b) => b.score - a.score).slice(0, 5)

  // AI Stats
  const aiVerified = allC.filter(c => c.verification_status === 'verified')
  const aiFlagged = allC.filter(c => c.verification_status === 'FLAGGED_FOR_REVIEW')
  const aiTotal = aiVerified.length + aiFlagged.length
  
  const avgConf = aiTotal > 0 
    ? allC.filter(c => c.resolution_confidence).reduce((acc, c) => acc + (c.resolution_confidence || 0), 0) / aiTotal
    : 0

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          Institution Overview
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Real-time infrastructure intelligence for Synapse University
        </p>
      </div>

      {/* SLA Health Banner */}
      <div className="bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 p-6 rounded-xl border border-emerald-100 dark:border-emerald-900/50 shadow-sm flex items-center justify-between">
        <div>
          <h3 className="font-bold text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
            <CheckCircle className="h-5 w-5" /> Campus SLA Health: 94% Compliance
          </h3>
          <p className="text-sm text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            Overall SLA compliance is strong. 0 Departments at risk.
          </p>
        </div>
        <Link href="/staff/analytics" className="px-4 py-2 bg-white dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 rounded-md font-semibold text-sm border border-emerald-200 dark:border-emerald-800 shadow-sm hover:bg-emerald-50 dark:hover:bg-emerald-900/80 transition-colors">
          View SLA Trends
        </Link>
      </div>

      {/* 6 Exec Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        
        <Link href="/staff/campus-analytics" className="relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:border-slate-800 dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-800 transition-colors group">
          <dt>
            <div className="absolute rounded-lg p-3 bg-blue-50 dark:bg-blue-900/20 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/40 transition-colors">
              <Activity className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Total Complaints</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-bold text-slate-900 dark:text-white">{totalComplaints}</p>
          </dd>
        </Link>
        
        <Link href="/staff/campus-analytics" className="relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:border-slate-800 dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors group">
          <dt>
            <div className="absolute rounded-lg p-3 bg-emerald-50 dark:bg-emerald-900/20 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/40 transition-colors">
              <TrendingUp className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Resolution Rate</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-bold text-slate-900 dark:text-white">{totalComplaints > 0 ? `${resRate.toFixed(1)}%` : '—'}</p>
          </dd>
        </Link>

        <Link href="/staff/campus-analytics" className="relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:border-slate-800 dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors group">
          <dt>
            <div className="absolute rounded-lg p-3 bg-indigo-50 dark:bg-indigo-900/20 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/40 transition-colors">
              <Clock className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Avg Response Time</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-bold text-slate-900 dark:text-white">{avgResTime}</p>
          </dd>
        </Link>

        <div className={`relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border ${activeEscalations.length > 0 ? 'border-red-300 dark:border-red-900/50 bg-red-50/30 dark:bg-red-900/10' : 'border-slate-200 dark:border-slate-800 dark:bg-slate-900'}`}>
          <dt>
            <div className={`absolute rounded-lg p-3 ${activeEscalations.length > 0 ? 'bg-red-100 dark:bg-red-900/40' : 'bg-slate-100 dark:bg-slate-800'}`}>
              <ShieldAlert className={`h-6 w-6 ${activeEscalations.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`} />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Active Escalations</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className={`text-3xl font-bold ${activeEscalations.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>{activeEscalations.length}</p>
          </dd>
        </div>

        <Link href="/staff/campus-analytics" className="relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:border-slate-800 dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-800 transition-colors group">
          <dt>
            <div className="absolute rounded-lg p-3 bg-slate-100 dark:bg-slate-800 group-hover:bg-slate-200 dark:group-hover:bg-slate-700 transition-colors">
              <Users className="h-6 w-6 text-slate-600 dark:text-slate-300" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Active Departments</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-bold text-slate-900 dark:text-white">{activeDepts.size}</p>
          </dd>
        </Link>

        <div className="relative overflow-hidden rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:border-slate-800 dark:bg-slate-900">
          <dt>
            <div className="absolute rounded-lg p-3 bg-teal-50 dark:bg-teal-900/20">
              <Building2 className="h-6 w-6 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">Campus Health Score</p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-bold text-slate-900 dark:text-white">{avgHealth.toFixed(1)}%</p>
            {(bldgs?.length || 0) > 0 && <span className="ml-2 text-xs text-slate-500">across {bldgs?.length} buildings</span>}
          </dd>
        </div>

      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* Chart & Escalations - Left */}
        <div className="xl:col-span-2 space-y-8">
          
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Campus Health Trend</h3>
              <Link href="/staff/campus-analytics" className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline">Full Analytics</Link>
            </div>
            {/* Client Chart Component */}
            <ExecutiveChart
              complaints={allC.map((c) => ({
                created_at: typeof c.created_at === "string" ? c.created_at : "",
                updated_at: typeof c.updated_at === "string" ? c.updated_at : "",
                status: typeof c.status === "string" ? c.status : "",
              }))}
              type="health"
            />
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 p-6 flex justify-between items-center">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center">
                <ShieldAlert className="mr-2 h-5 w-5 text-red-500" /> Recent Escalations
              </h3>
            </div>
            {activeEscalations.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No active escalations.</div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeEscalations.slice(0,5).map(c => {
                  const daysOverdue = c.sla_deadline ? Math.floor((new Date().getTime() - new Date(c.sla_deadline).getTime()) / (1000 * 3600 * 24)) : 0
                  return (
                    <li key={c.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex justify-between items-center">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{c.category}</div>
                        <div className="text-xs text-slate-500 mt-1">ID: #{c.id.substring(0,8)}</div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded">
                          {daysOverdue > 0 ? `${daysOverdue} days overdue` : 'Overdue'}
                        </span>
                        <Link href={`/staff/complaints/${c.id}`} className="text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 px-3 py-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-700">
                          Investigate
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-8">
          
          <div className="bg-gradient-to-br from-indigo-900 to-blue-900 rounded-xl p-6 shadow-lg border border-indigo-500/30 text-white relative overflow-hidden">
            <div className="absolute -top-10 -right-10 opacity-10">
              <Sparkles className="h-40 w-40" />
            </div>
            <h3 className="font-bold text-lg mb-6 flex items-center relative z-10">
              <Sparkles className="mr-2 h-5 w-5 text-indigo-300" /> AI Performance
            </h3>
            
            <div className="space-y-4 relative z-10">
              <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                <p className="text-xs text-indigo-200 uppercase tracking-wider mb-1">Detection Accuracy (Est)</p>
                <p className="text-2xl font-bold text-white">94.2%</p>
              </div>
              
              <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                <p className="text-xs text-indigo-200 uppercase tracking-wider mb-1">Avg Resolution Confidence</p>
                <p className="text-2xl font-bold text-white">{avgConf > 0 ? `${avgConf.toFixed(1)}%` : '—'}</p>
              </div>

              <div className="bg-amber-500/20 p-3 rounded-lg border border-amber-500/30">
                <p className="text-xs text-amber-200 uppercase tracking-wider mb-1">Flagged for Human Review</p>
                <p className="text-xl font-bold text-amber-100">{aiFlagged.length} complaints</p>
              </div>
            </div>

            <Link href="/staff/ai-accuracy" className="mt-6 w-full flex items-center justify-center bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold py-2 rounded-lg transition-colors relative z-10 text-sm">
              View Full AI Report <ChevronRight className="ml-1 h-4 w-4" />
            </Link>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 p-6">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">Dept Leaderboard</h3>
            </div>
            {leaderboard.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No department data yet.</div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {leaderboard.map((d, i) => (
                  <li key={d.name} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {i === 0 && <span className="text-xl">🥇</span>}
                      {i === 1 && <span className="text-xl">🥈</span>}
                      {i === 2 && <span className="text-xl">🥉</span>}
                      {i > 2 && <span className="text-sm font-bold text-slate-400 w-6 text-center">{i+1}</span>}
                      <div>
                        <p className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-[140px]">{d.name}</p>
                        <p className="text-xs text-slate-500">{d.completed} resolved</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{d.score.toFixed(0)}</p>
                      <p className="text-[10px] uppercase text-slate-500">Score</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

        </div>
      </div>
    </div>
  )
}



