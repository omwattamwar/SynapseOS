"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { collection, getDocs } from "firebase/firestore"
import { BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { Download, AlertTriangle } from "lucide-react"
import Link from "next/link"

export default function CampusAnalytics() {
  const [loading, setLoading] = useState(true)
  const [complaints, setComplaints] = useState<any[]>([])
  const [buildings, setBuildings] = useState<Record<string, string>>({})
  const [rooms, setRooms] = useState<Record<string, any>>({})
  const [timeRange, setTimeRange] = useState("LAST_QUARTER")

  useEffect(() => {
    async function loadData() {
      const cSnap = await getDocs(collection(db, 'complaints'))
      setComplaints(cSnap.docs.map(d => ({ id: d.id, ...d.data() })))

      const bSnap = await getDocs(collection(db, 'buildings'))
      const bMap: Record<string, string> = {}
      bSnap.docs.forEach(b => bMap[b.id] = b.data().name)
      setBuildings(bMap)

      const rSnap = await getDocs(collection(db, 'rooms'))
      const rMap: Record<string, any> = {}
      rSnap.docs.forEach(r => rMap[r.id] = { id: r.id, ...r.data() })
      setRooms(rMap)

      setLoading(false)
    }
    loadData()
  }, [])

  // Time Filtering
  const now = new Date()
  const filtered = complaints.filter(c => {
    const d = new Date(c.created_at)
    if (timeRange === "THIS_WEEK") return d >= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    if (timeRange === "THIS_MONTH") return d >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    if (timeRange === "LAST_QUARTER") return d >= new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
    if (timeRange === "LAST_YEAR") return d >= new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
    return true
  })

  // 1. Multi-Building Comparison (Total vs Resolved)
  const bldgStats: Record<string, { total: number, resolved: number, ms: number }> = {}
  filtered.forEach(c => {
    if (!c.building_id) return
    const bName = buildings[c.building_id] || 'Unknown'
    if (!bldgStats[bName]) bldgStats[bName] = { total: 0, resolved: 0, ms: 0 }
    
    bldgStats[bName].total++
    if (['resolved', 'verified'].includes(c.status)) {
      bldgStats[bName].resolved++
      bldgStats[bName].ms += (new Date(c.updated_at).getTime() - new Date(c.created_at).getTime())
    }
  })
  
  const bldgData = Object.keys(bldgStats).map(name => {
    const s = bldgStats[name]
    const avgHrs = s.resolved > 0 ? (s.ms / s.resolved / 3600000) : 0
    return { name, Total: s.total, Resolved: s.resolved, AvgHrs: parseFloat(avgHrs.toFixed(1)) }
  })

  // 2. Category Pie & Bar
  const catStats: Record<string, { count: number, ms: number, resolved: number }> = {}
  filtered.forEach(c => {
    if (!catStats[c.category]) catStats[c.category] = { count: 0, ms: 0, resolved: 0 }
    catStats[c.category].count++
    if (['resolved', 'verified'].includes(c.status)) {
      catStats[c.category].resolved++
      catStats[c.category].ms += (new Date(c.updated_at).getTime() - new Date(c.created_at).getTime())
    }
  })

  const catPie = Object.keys(catStats).map(name => ({ name, value: catStats[name].count }))
  const catBar = Object.keys(catStats).map(name => {
    const s = catStats[name]
    const hrs = s.resolved > 0 ? (s.ms / s.resolved / 3600000) : 0
    return { name, hours: parseFloat(hrs.toFixed(1)) }
  })

  const COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899']

  // 3. Monthly Trends (Stacked Area)
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const trendMap: Record<string, { month: string, OPEN: number, IN_PROGRESS: number, RESOLVED: number, sort: string }> = {}
  
  filtered.forEach(c => {
    const d = new Date(c.created_at)
    const mKey = `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2, '0')}`
    if (!trendMap[mKey]) {
      trendMap[mKey] = { month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`, OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0, sort: mKey }
    }
    if (c.status === 'open' || c.status === 'assigned' || c.status === 'escalated') trendMap[mKey].OPEN++
    else if (c.status === 'in_progress') trendMap[mKey].IN_PROGRESS++
    else trendMap[mKey].RESOLVED++
  })
  const trendData = Object.values(trendMap).sort((a,b) => a.sort.localeCompare(b.sort))

  // 4. Top 10 Problematic Rooms
  const roomCount: Record<string, number> = {}
  filtered.forEach(c => {
    if (c.room_id) roomCount[c.room_id] = (roomCount[c.room_id] || 0) + 1
  })
  
  const badRooms = Object.keys(roomCount).map(id => {
    const r = rooms[id]
    return {
      id,
      name: r?.name || 'Unknown',
      building: buildings[r?.building_id] || 'Unknown',
      health: r?.health_score || 100,
      complaints: roomCount[id]
    }
  }).sort((a,b) => b.complaints - a.complaints).slice(0, 10)


  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 text-white p-3 rounded shadow-lg border border-slate-700 text-xs">
          <p className="font-bold mb-1">{label || payload[0].name}</p>
          {payload.map((p:any, i:number) => (
            <p key={i} style={{ color: p.color }}>{p.name}: {p.value}</p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
            Campus-Wide Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Deep multi-dimensional analysis of infrastructure performance.</p>
        </div>
        
        <div className="flex gap-2">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="block w-full sm:w-48 rounded-md border-0 py-1.5 pl-3 pr-10 text-slate-900 dark:text-white dark:bg-slate-800 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm sm:leading-6"
          >
            <option value="THIS_WEEK">This Week</option>
            <option value="THIS_MONTH">This Month</option>
            <option value="LAST_QUARTER">Last Quarter</option>
            <option value="LAST_YEAR">Last Year</option>
            <option value="ALL_TIME">All Time</option>
          </select>
          
          <Link href="/staff/exports" className="inline-flex items-center px-3 py-1.5 border border-slate-300 dark:border-slate-700 text-sm font-medium rounded-md text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-colors">
            <Download className="mr-1.5 h-4 w-4" /> Export
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500">Processing analytics...</div>
      ) : (
        <div className="space-y-8">
          
          {/* Building Comparison */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-6">Building Comparison (Total vs Resolved)</h3>
            <div className="h-[350px] w-full">
              {bldgData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No building data available for this period.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bldgData} margin={{ top: 5, right: 0, bottom: 20, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)"  vertical={false} />
                    <XAxis dataKey="name" tick={{fontSize: 11, fill: '#64748b'}} interval={0} angle={-30} textAnchor="end" />
                    <YAxis tick={{fontSize: 11, fill: '#64748b'}} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="Total" fill="var(--chart-text)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Resolved" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Category Pie */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white mb-6">Complaint Distribution by Category</h3>
              <div className="h-[300px] w-full">
                {catPie.length === 0 ? (
                   <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No data</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={catPie} cx="50%" cy="50%" innerRadius={70} outerRadius={110} paddingAngle={2} dataKey="value">
                        {catPie.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Category Bar (Hours) */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white mb-6">Avg Resolution Time by Category (Hrs)</h3>
              <div className="h-[300px] w-full">
                {catBar.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No data</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={catBar} layout="vertical" margin={{ top: 5, right: 30, bottom: 5, left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)"  horizontal={false} />
                      <XAxis type="number" tick={{fontSize: 11, fill: '#64748b'}} />
                      <YAxis dataKey="name" type="category" tick={{fontSize: 10, fill: '#64748b'}} width={90} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="hours" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
            
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            
            {/* Monthly Area Chart */}
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-bold text-slate-900 dark:text-white mb-6">Status Trends Over Time</h3>
              <div className="h-[350px] w-full">
                {trendData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">No trend data available.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)"  vertical={false} />
                      <XAxis dataKey="month" tick={{fontSize: 11, fill: '#64748b'}} />
                      <YAxis tick={{fontSize: 11, fill: '#64748b'}} />
                      <Tooltip content={<CustomTooltip />} />
                      <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px' }} />
                      <Area type="monotone" dataKey="resolved" stackId="1" stroke="#10b981" fill="#10b981" fillOpacity={0.6} />
                      <Area type="monotone" dataKey="in_progress" stackId="1" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.6} />
                      <Area type="monotone" dataKey="open" stackId="1" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.6} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Problematic Rooms Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
              <div className="border-b border-slate-200 dark:border-slate-800 p-6">
                <h3 className="font-bold text-slate-900 dark:text-white">Top Problematic Rooms</h3>
                <p className="text-xs text-slate-500 mt-1">Highest complaint density</p>
              </div>
              <div className="flex-1 overflow-y-auto">
                {badRooms.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">No problematic rooms yet.</div>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {badRooms.map((r, i) => (
                      <li key={r.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex justify-between items-center transition-colors">
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-slate-400 w-4">{i+1}.</span>
                          <div>
                            <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center">
                              {r.name}
                              {r.health < 60 && <AlertTriangle className="ml-2 h-3 w-3 text-red-500" />}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[120px]">{r.building}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                            {r.complaints} issues
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  )
}


