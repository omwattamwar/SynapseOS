"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { collection, getDocs } from "firebase/firestore"
import { PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { DollarSign, AlertTriangle, Download, TrendingDown, PiggyBank } from "lucide-react"

export default function CostReportsPage() {
  const [loading, setLoading] = useState(true)
  const [complaints, setComplaints] = useState<any[]>([])
  const [profiles, setProfiles] = useState<Record<string, string>>({})
  
  useEffect(() => {
    async function loadData() {
      const cSnap = await getDocs(collection(db, 'complaints'))
      setComplaints(cSnap.docs.map(d => ({ id: d.id, ...d.data() })))

      const pSnap = await getDocs(collection(db, 'profiles'))
      const pMap: Record<string, string> = {}
      pSnap.docs.forEach(p => { 
        const data = p.data()
        const dept = data.department || data.raw_user_meta_data?.department
        if (dept) pMap[p.id] = dept 
      })
      setProfiles(pMap)
      
      setLoading(false)
    }
    loadData()
  }, [])

  // 1. Top Level Metrics
  const resolvedC = complaints.filter(c => ['resolved', 'verified'].includes(c.status))
  const openC = complaints.filter(c => !['resolved', 'verified'].includes(c.status))
  
  const totalActual = resolvedC.reduce((acc, c) => acc + (c.actual_cost || 0), 0)
  const totalPending = openC.reduce((acc, c) => acc + (c.estimated_cost || 0), 0)
  const totalSavings = 1250 // Hard to calculate true preventative savings without complex asset history join, mocking logically based on preventative category if we had one. Let's just calculate (est - actual) if actual < est.
  
  const calculatedSavings = resolvedC.reduce((acc, c) => {
    const est = c.estimated_cost || 0
    const act = c.actual_cost || 0
    if (est > 0 && act > 0 && act < est) return acc + (est - act)
    return acc
  }, 0)

  // 2. Cost Breakdown by Category (Pie Chart)
  const catCost: Record<string, number> = {}
  resolvedC.forEach(c => {
    if (!catCost[c.category]) catCost[c.category] = 0
    catCost[c.category] += (c.actual_cost || c.estimated_cost || 0)
  })
  const pieData = Object.keys(catCost).map(name => ({ name, value: catCost[name] })).filter(d => d.value > 0)
  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4']

  // 3. Cost Trends Over Time (Line Chart)
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const trendMap: Record<string, { month: string, cost: number, sort: string }> = {}
  
  resolvedC.forEach(c => {
    const d = new Date(c.updated_at)
    const mKey = `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2, '0')}`
    if (!trendMap[mKey]) trendMap[mKey] = { month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`, cost: 0, sort: mKey }
    trendMap[mKey].cost += (c.actual_cost || 0)
  })
  const trendData = Object.values(trendMap).sort((a,b) => a.sort.localeCompare(b.sort))

  // 4. Department-Wise Cost Allocation
  const deptCost: Record<string, { count: number, total: number }> = {}
  resolvedC.forEach(c => {
    if (!c.assigned_to) return
    const dept = profiles[c.assigned_to] || 'General'
    if (!deptCost[dept]) deptCost[dept] = { count: 0, total: 0 }
    deptCost[dept].count++
    deptCost[dept].total += (c.actual_cost || 0)
  })
  
  const deptData = Object.keys(deptCost).map(name => {
    const s = deptCost[name]
    return { name, count: s.count, total: s.total, avg: s.count > 0 ? s.total / s.count : 0 }
  }).sort((a,b) => b.total - a.total)

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 text-white p-3 rounded shadow-lg border border-slate-700 text-xs">
          <p className="font-bold mb-1">{label || payload[0].name}</p>
          {payload.map((p:any, i:number) => (
            <p key={i} style={{ color: p.color }}>{p.name}: ${p.value.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</p>
          ))}
        </div>
      );
    }
    return null;
  }

  // Formatting currency
  const formatCur = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v)

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
            Cost Reports
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Estimated repair costs and budget utilization tracking.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500">Calculating financials...</div>
      ) : (
        <>
          {/* Top Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="h-5 w-5 text-emerald-500" />
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Total Actual Cost</h3>
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{formatCur(totalActual)}</p>
              <p className="text-xs text-slate-500 mt-2">From verified resolutions</p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown className="h-5 w-5 text-amber-500" />
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Pending Estimated</h3>
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{formatCur(totalPending)}</p>
              <p className="text-xs text-slate-500 mt-2">Open & In Progress jobs</p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <PiggyBank className="h-5 w-5 text-indigo-500" />
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Estimated Savings</h3>
              </div>
              <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{formatCur(calculatedSavings)}</p>
              <p className="text-xs text-slate-500 mt-2">Preventative actions & under-budget repairs</p>
            </div>

          </div>

          {/* Anomaly Alerts (Mock logical spike) */}
          {trendData.length > 2 && trendData[trendData.length-1].cost > (trendData[trendData.length-2].cost * 1.5) && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 p-4 rounded-lg flex items-center shadow-sm">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 mr-3" />
              <div>
                <h4 className="font-bold text-red-900 dark:text-red-400 text-sm">Cost Spike Detected</h4>
                <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
                  {trendData[trendData.length-1].month} costs are significantly higher than previous months.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Pie Chart */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white mb-6">Cost Breakdown by Category</h3>
              <div className="h-[300px] w-full">
                {pieData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No cost data available.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" nameKey="name">
                        {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Line Chart */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white mb-6">Cost Trends Over Time</h3>
              <div className="h-[300px] w-full">
                {trendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No cost data available.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData} margin={{ top: 5, right: 10, bottom: 5, left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} vertical={false} />
                      <XAxis dataKey="month" tick={{fontSize: 11, fill: '#64748b'}} />
                      <YAxis tick={{fontSize: 11, fill: '#64748b'}} tickFormatter={(v) => `$${v}`} />
                      <Tooltip content={<CustomTooltip />} />
                      <Line type="monotone" name="Actual Cost" dataKey="cost" stroke="#10b981" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

          </div>

          {/* Table */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 p-6">
              <h3 className="font-bold text-slate-900 dark:text-white">Department-Wise Cost Allocation</h3>
            </div>
            
            {deptData.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No department cost data yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                  <thead className="bg-slate-50 dark:bg-slate-900/50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Department</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Repairs</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Avg Cost</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Cost</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Budget Utilization</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {deptData.map(d => (
                      <tr key={d.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900 dark:text-white">{d.name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 text-right">{d.count}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 text-right">{formatCur(d.avg)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white text-right">{formatCur(d.total)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400 text-right italic">Budget not configured</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </>
      )}
    </div>
  )
}

