"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { collection, getDocs } from "firebase/firestore"
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { BarChart3, Download } from "lucide-react"

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [complaints, setComplaints] = useState<any[]>([])
  const [profiles, setProfiles] = useState<Record<string, string>>({})
  
  const [timeRange, setTimeRange] = useState("THIS_MONTH")

  useEffect(() => {
    async function loadData() {
      const snap = await getDocs(collection(db, 'complaints'))
      setComplaints(snap.docs.map(d => ({ id: d.id, ...d.data() })))

      const profSnap = await getDocs(collection(db, 'profiles'))
      const profMap: Record<string, string> = {}
      profSnap.docs.forEach(p => {
        const data = p.data()
        const dept = data.department || data.raw_user_meta_data?.department
        if (dept) {
          profMap[p.id] = dept
        }
      })
      setProfiles(profMap)
      setLoading(false)
    }
    loadData()
  }, [])

  // Time Filtering
  const now = new Date()
  const filtered = complaints.filter(j => {
    const d = new Date(j.created_at)
    if (timeRange === "THIS_WEEK") return d >= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    if (timeRange === "THIS_MONTH") return d >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    if (timeRange === "LAST_3_MONTHS") return d >= new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    return true // ALL_TIME
  })

  // 1. Complaints Over Time
  const timeDataMap: Record<string, number> = {}
  filtered.forEach(c => {
    const dateStr = c.created_at.split('T')[0]
    timeDataMap[dateStr] = (timeDataMap[dateStr] || 0) + 1
  })
  const timeData = Object.keys(timeDataMap).sort().map(date => ({ date, count: timeDataMap[date] }))

  // 2. Complaints by Category
  const catDataMap: Record<string, number> = {}
  filtered.forEach(c => {
    catDataMap[c.category] = (catDataMap[c.category] || 0) + 1
  })
  const catData = Object.keys(catDataMap).map(name => ({ name, count: catDataMap[name] }))

  // 3. Status Distribution
  const statusDataMap: Record<string, number> = {}
  filtered.forEach(c => {
    statusDataMap[c.status] = (statusDataMap[c.status] || 0) + 1
  })
  const statusData = Object.keys(statusDataMap).map(name => ({ name, value: statusDataMap[name] }))
  const COLORS = ['#6366f1', '#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6']

  // 4. Avg Resolution Time by Department
  const deptTimeMap: Record<string, { totalMs: number, count: number }> = {}
  filtered.forEach(c => {
    if (['resolved', 'verified'].includes(c.status) && c.assigned_to) {
      const dept = profiles[c.assigned_to] || 'Unknown'
      const ms = new Date(c.updated_at).getTime() - new Date(c.created_at).getTime()
      if (!deptTimeMap[dept]) deptTimeMap[dept] = { totalMs: 0, count: 0 }
      deptTimeMap[dept].totalMs += ms
      deptTimeMap[dept].count++
    }
  })
  const deptData = Object.keys(deptTimeMap).map(name => {
    const hrs = deptTimeMap[name].totalMs / deptTimeMap[name].count / (1000 * 60 * 60)
    return { name, hours: parseFloat(hrs.toFixed(1)) }
  })

  // Custom tooltips
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-slate-800 p-3 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 text-sm">
          <p className="font-bold text-slate-900 dark:text-white mb-1">{label || payload[0].name}</p>
          <p className="text-indigo-600 dark:text-indigo-400">
            Value: {payload[0].value}
          </p>
        </div>
      );
    }
    return null;
  };

  const handleExport = (format: 'PDF' | 'CSV') => {
    if (format === 'CSV') {
      const csvRows = ["ID,Category,Status,Severity,CreatedAt,ResolvedAt"]
      filtered.forEach(c => {
        csvRows.push(`${c.id},${c.category},${c.status},${c.ai_severity},${c.created_at},${c.resolved_at||''}`)
      })
      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `analytics_export_${new Date().toISOString().split('T')[0]}.csv`
      a.click()
    } else {
      alert("PDF Export triggers a serverless function in production.")
    }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
            Analytics & Reports
          </h2>
        </div>
        
        <div className="flex gap-2">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="block w-full sm:w-48 rounded-md border-0 py-1.5 pl-3 pr-10 text-slate-900 dark:text-white dark:bg-slate-800 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-indigo-600 sm:text-sm sm:leading-6"
          >
            <option value="THIS_WEEK">This Week</option>
            <option value="THIS_MONTH">This Month</option>
            <option value="LAST_3_MONTHS">Last 3 Months</option>
            <option value="ALL_TIME">All Time</option>
          </select>
          
          <button onClick={() => handleExport('CSV')} className="inline-flex items-center px-3 py-1.5 border border-slate-300 dark:border-slate-700 text-sm font-medium rounded-md text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm">
            <Download className="mr-1.5 h-4 w-4" /> CSV
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Generating analytics...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Chart 1: Over Time */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-6">Complaints Over Time</h3>
            <div className="h-[300px] w-full">
              {timeData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-300 dark:border-slate-700 rounded">No data available yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={timeData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" tick={{fontSize: 12, fill: '#64748b'}} tickFormatter={(v) => v.substring(5)} />
                    <YAxis tick={{fontSize: 12, fill: '#64748b'}} allowDecimals={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} dot={{r: 4, fill: '#6366f1', strokeWidth: 0}} activeDot={{r: 6}} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Chart 2: Category */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-6">Complaints by Category</h3>
            <div className="h-[300px] w-full">
              {catData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-300 dark:border-slate-700 rounded">No data available yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={catData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{fontSize: 10, fill: '#64748b'}} interval={0} angle={-45} textAnchor="end" height={60} />
                    <YAxis tick={{fontSize: 12, fill: '#64748b'}} allowDecimals={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Chart 3: Status Distribution */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-6">Status Distribution</h3>
            <div className="h-[300px] w-full">
              {statusData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-300 dark:border-slate-700 rounded">No data available yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={5} dataKey="value">
                      {statusData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Chart 4: Dept Resolution Time */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-6">Avg Resolution Time by Dept (Hrs)</h3>
            <div className="h-[300px] w-full">
              {deptData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-300 dark:border-slate-700 rounded">No data available yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData} layout="vertical" margin={{ top: 5, right: 30, bottom: 5, left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{fontSize: 12, fill: '#64748b'}} />
                    <YAxis dataKey="name" type="category" tick={{fontSize: 12, fill: '#64748b'}} width={80} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="hours" fill="#10b981" radius={[0, 4, 4, 0]} barSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

        </div>
      )}
    </div>
  )
}

