"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { collection, getDocs } from "firebase/firestore"
import { Users, CheckCircle, Target, TrendingUp, ChevronDown, ChevronUp } from "lucide-react"

export default function DepartmentPerformance() {
  const [loading, setLoading] = useState(true)
  const [departments, setDepartments] = useState<any[]>([])
  const [sortField, setSortField] = useState("score")
  const [sortAsc, setSortAsc] = useState(false)
  const [expandedDept, setExpandedDept] = useState<string | null>(null)

  useEffect(() => {
    async function loadData() {
      const complaintsSnap = await getDocs(collection(db, 'complaints'))
      const complaints = complaintsSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[]
      
      const profsSnap = await getDocs(collection(db, 'profiles'))
      const profMap: Record<string, string> = {}
      profsSnap.docs.forEach(p => {
        const data = p.data()
        const dept = data.department || data.raw_user_meta_data?.department
        if (dept) {
          profMap[p.id] = dept
        }
      })

      const deptStats: Record<string, any> = {}
      
      complaints.forEach(c => {
        if (!c.assigned_to) return
        const deptName = profMap[c.assigned_to] || 'Unassigned Dept'
        if (!deptStats[deptName]) {
          deptStats[deptName] = { 
            name: deptName, assigned: 0, completed: 0, onTime: 0, 
            escalations: 0, totalMs: 0, delayMs: 0, complaints: [] 
          }
        }
        
        const stat = deptStats[deptName]
        stat.assigned++
        stat.complaints.push(c)
        
        if (c.status === 'escalated') stat.escalations++
        
        if (['resolved', 'resolved_pending_verification', 'verified'].includes(c.status)) {
          stat.completed++
          const resMs = new Date(c.updated_at).getTime() - new Date(c.created_at).getTime()
          stat.totalMs += resMs
          
          if (c.sla_deadline) {
            const overMs = new Date(c.updated_at).getTime() - new Date(c.sla_deadline).getTime()
            if (overMs <= 0) stat.onTime++
            else stat.delayMs += overMs
          }
        }
      })

      const finalData = Object.keys(deptStats).map(key => {
        const d = deptStats[key]
        d.onTimePercent = d.assigned > 0 ? (d.onTime / d.assigned) * 100 : 0
        d.avgResHrs = d.completed > 0 ? d.totalMs / d.completed / (1000 * 60 * 60) : 0
        d.avgDelayHrs = d.completed > 0 ? d.delayMs / d.completed / (1000 * 60 * 60) : 0
        
        // Score = (On-Time / Assigned) * 100 - (Escalations * 5) - (Avg Delay Hrs / 10)
        let score = d.onTimePercent - (d.escalations * 5) - (d.avgDelayHrs / 10)
        d.score = Math.max(0, Math.min(100, score))
        return d
      })

      setDepartments(finalData)
      setLoading(false)
    }
    loadData()
  }, [])

  const handleSort = (field: string) => {
    if (sortField === field) setSortAsc(!sortAsc)
    else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const sortedDepts = [...departments].sort((a, b) => {
    let valA = a[sortField]
    let valB = b[sortField]
    if (typeof valA === 'string') {
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA)
    }
    return sortAsc ? valA - valB : valB - valA
  })

  // Aggregates
  const sysAssigned = departments.reduce((acc, d) => acc + d.assigned, 0)
  const sysCompleted = departments.reduce((acc, d) => acc + d.completed, 0)
  const sysOnTime = sysAssigned > 0 ? (departments.reduce((acc, d) => acc + d.onTime, 0) / sysAssigned) * 100 : 0
  const sysScore = departments.length > 0 ? departments.reduce((acc, d) => acc + d.score, 0) / departments.length : 0

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          Department Performance
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Accountability metrics and SLA compliance across campus departments.
        </p>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm flex items-center">
          <div className="p-3 bg-indigo-100 dark:bg-indigo-900/50 rounded-lg mr-4">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sysAssigned}</p>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Assigned</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm flex items-center">
          <div className="p-3 bg-emerald-100 dark:bg-emerald-900/50 rounded-lg mr-4">
            <CheckCircle className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sysCompleted}</p>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Completed</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm flex items-center">
          <div className="p-3 bg-amber-100 dark:bg-amber-900/50 rounded-lg mr-4">
            <Target className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sysOnTime.toFixed(1)}%</p>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Avg On-Time %</p>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm flex items-center">
          <div className="p-3 bg-blue-100 dark:bg-blue-900/50 rounded-lg mr-4">
            <TrendingUp className="h-6 w-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sysScore.toFixed(1)}</p>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Avg Accountability</p>
          </div>
        </div>
      </div>

      {/* Performance Table */}
      <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-slate-500">Loading performance data...</div>
        ) : sortedDepts.length === 0 ? (
          <div className="text-center py-12 text-slate-500 italic">No department data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-900/50">
                <tr>
                  <th onClick={() => handleSort('name')} className="cursor-pointer py-3.5 pl-4 pr-3 text-left text-xs font-semibold text-slate-900 dark:text-white sm:pl-6 hover:bg-slate-100 dark:hover:bg-slate-800">
                    Department {sortField === 'name' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('assigned')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    Assigned {sortField === 'assigned' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('completed')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    Completed {sortField === 'completed' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('onTimePercent')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    On-Time % {sortField === 'onTimePercent' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('escalations')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    Escalations {sortField === 'escalations' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('avgResHrs')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hidden sm:table-cell hover:bg-slate-100 dark:hover:bg-slate-800">
                    Avg Response {sortField === 'avgResHrs' && (sortAsc ? '↑' : '↓')}
                  </th>
                  <th onClick={() => handleSort('score')} className="cursor-pointer px-3 py-3.5 text-right text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800">
                    Accountability {sortField === 'score' && (sortAsc ? '↑' : '↓')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-slate-800">
                {sortedDepts.map((d) => (
                  <tr key={d.name} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer" onClick={() => setExpandedDept(expandedDept === d.name ? null : d.name)}>
                    <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-slate-900 dark:text-white sm:pl-6 flex items-center gap-2">
                      {expandedDept === d.name ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                      {d.name}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500 dark:text-slate-400 text-right">{d.assigned}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500 dark:text-slate-400 text-right">{d.completed}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-right">
                      <span className={`font-semibold ${d.onTimePercent >= 80 ? 'text-emerald-600 dark:text-emerald-400' : d.onTimePercent >= 60 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                        {d.onTimePercent.toFixed(1)}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500 dark:text-slate-400 text-right">
                      <span className={d.escalations > 0 ? 'text-red-600 font-bold' : ''}>{d.escalations}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500 dark:text-slate-400 text-right hidden sm:table-cell">
                      {d.avgResHrs.toFixed(1)}h
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-sm text-right">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold
                        ${d.score >= 90 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-400' : ''}
                        ${d.score >= 70 && d.score < 90 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400' : ''}
                        ${d.score < 70 ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-400' : ''}
                      `}>
                        {d.score.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      
    </div>
  )
}

