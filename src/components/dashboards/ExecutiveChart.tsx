"use client"

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

export default function ExecutiveChart({ complaints, type }: { complaints: any[], type: string }) {
  
  if (complaints.length === 0) {
    return <div className="h-[300px] flex items-center justify-center text-slate-400 text-sm italic border border-dashed border-slate-200 dark:border-slate-800 rounded">Campus health data will appear as complaints are resolved.</div>
  }

  // Generate a mock 30-day health trend based on complaint resolution velocity
  // In reality, you'd query a time-series DB for historical room scores.
  const data = []
  let currentHealth = 85 // starting point
  const now = new Date()

  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
    const dateStr = d.toISOString().split('T')[0]
    
    // find complaints created on this day (decrease health)
    const createdToday = complaints.filter(c => typeof c.created_at === 'string' && c.created_at.startsWith(dateStr)).length
    // find complaints resolved on this day (increase health)
    const resolvedToday = complaints.filter(c => typeof c.updated_at === 'string' && c.updated_at.startsWith(dateStr) && ['resolved', 'resolved_pending_verification', 'verified'].includes(c.status)).length

    currentHealth = Math.min(100, Math.max(0, currentHealth - (createdToday * 0.5) + (resolvedToday * 1.2)))
    
    data.push({
      date: dateStr.substring(5),
      health: parseFloat(currentHealth.toFixed(1))
    })
  }

  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 10, bottom: 5, left: -20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} vertical={false} />
          <XAxis dataKey="date" tick={{fontSize: 12, fill: '#64748b'}} />
          <YAxis domain={[0, 100]} tick={{fontSize: 12, fill: '#64748b'}} />
          <Tooltip 
            contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#fff', borderRadius: '8px' }}
            itemStyle={{ color: '#38bdf8' }}
          />
          <Line type="monotone" dataKey="health" stroke="#0ea5e9" strokeWidth={3} dot={false} activeDot={{r: 6}} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

