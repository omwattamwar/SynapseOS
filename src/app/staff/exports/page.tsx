"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { collection, getDocs } from "firebase/firestore"
import { FileText, FileSpreadsheet, Download, Calendar, Mail, FileArchive, CheckCircle } from "lucide-react"

export default function ExportsPage() {
  const [complaints, setComplaints] = useState<any[]>([])
  const [downloading, setDownloading] = useState<string | null>(null)
  
  // Scheduled report state
  const [scheduledEnabled, setScheduledEnabled] = useState(true)

  useEffect(() => {
    async function loadData() {
      const cSnap = await getDocs(collection(db, 'complaints'))
      setComplaints(cSnap.docs.map(d => ({ id: d.id, ...d.data() })))
    }
    loadData()
  }, [])

  const generateCSV = (reportType: string) => {
    setDownloading(reportType)
    
    setTimeout(() => {
      let csvRows = []
      
      if (reportType === 'FULL_DB') {
        csvRows = ["ID,Category,Status,Severity,Created_At,Assigned_To,Verification_Status"]
        complaints.forEach(c => {
          csvRows.push(`${c.id},${c.category},${c.status},${c.ai_severity},${c.created_at},${c.assigned_to||'None'},${c.verification_status||'None'}`)
        })
      } else if (reportType === 'AI_AUDIT') {
        csvRows = ["ID,Detected_Object,Confidence,Severity,AI_Reasoning"]
        complaints.filter(c => c.ai_severity).forEach(c => {
          csvRows.push(`${c.id},${c.ai_detected_object},${c.resolution_confidence},${c.ai_severity},"${c.ai_reasoning?.replace(/"/g, '""')}"`)
        })
      } else {
        csvRows = ["Data,Not,Available,For,Mock"]
      }

      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `synapseos_${reportType.toLowerCase()}_${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      
      setDownloading(null)
    }, 1000)
  }

  const reports = [
    { id: 'MONTHLY', title: 'Monthly Institutional Report', desc: 'Executive summary with charts (PDF/CSV).', icon: FileText, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/20' },
    { id: 'DEPT', title: 'Department Performance', desc: 'Accountability scores and SLA metrics.', icon: FileSpreadsheet, color: 'text-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-900/20' },
    { id: 'AI_AUDIT', title: 'AI Accuracy Audit', desc: 'Proof of AI reliability and reasoning logs.', icon: FileText, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/20' },
    { id: 'COSTS', title: 'Cost Analysis Report', desc: 'Financial breakdowns by category and department.', icon: FileSpreadsheet, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-900/20' },
    { id: 'HEALTH', title: 'Infrastructure Health', desc: 'Digital Twin snapshots and chronic issues.', icon: FileText, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-900/20' },
    { id: 'FULL_DB', title: 'Full Complaint Database', desc: 'Raw CSV dump of all complaints with filters.', icon: FileArchive, color: 'text-slate-500', bg: 'bg-slate-100 dark:bg-slate-800' },
  ]

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          Exports & Reports
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Download institutional data in PDF, CSV, or Excel formats.
        </p>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {reports.map(r => (
          <div key={r.id} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div>
              <div className={`p-3 rounded-lg ${r.bg} inline-block mb-4`}>
                <r.icon className={`h-6 w-6 ${r.color}`} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white mb-1">{r.title}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">{r.desc}</p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <select className="block w-32 rounded-md border-0 py-1.5 pl-3 pr-8 text-xs text-slate-900 dark:text-white dark:bg-slate-800 ring-1 ring-inset ring-slate-300 dark:ring-slate-700">
                <option>Last 30 Days</option>
                <option>Last Quarter</option>
                <option>All Time</option>
              </select>
              <button 
                onClick={() => generateCSV(r.id)}
                disabled={downloading === r.id}
                className="inline-flex items-center px-3 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold rounded-md hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                {downloading === r.id ? 'Generating...' : <><Download className="mr-1.5 h-3.5 w-3.5" /> Generate</>}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Scheduled Reports */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-800 p-6 flex justify-between items-center">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center">
              <Calendar className="mr-2 h-5 w-5 text-indigo-500" /> Scheduled Deliveries
            </h3>
            <button 
              onClick={() => setScheduledEnabled(!scheduledEnabled)}
              className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${scheduledEnabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'}`}
            >
              <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${scheduledEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
            </button>
          </div>
          <div className="p-6 flex-1">
            <ul className="space-y-4">
              <li className="flex gap-4 items-start">
                <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-full mt-1"><Mail className="h-4 w-4 text-slate-500" /></div>
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">Monthly Executive Summary</p>
                  <p className="text-xs text-slate-500 mt-1">Sent to dean@synapse.edu on the 1st of every month.</p>
                </div>
              </li>
              <li className="flex gap-4 items-start">
                <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-full mt-1"><Mail className="h-4 w-4 text-slate-500" /></div>
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">Weekly Department Audit</p>
                  <p className="text-xs text-slate-500 mt-1">Sent to hod@synapse.edu every Monday at 8:00 AM.</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* History Log */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-800 p-6">
            <h3 className="font-bold text-slate-900 dark:text-white flex items-center">
              <CheckCircle className="mr-2 h-5 w-5 text-emerald-500" /> Recent Exports
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto">
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              <li className="p-4 flex justify-between items-center text-sm">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">synapseos_full_db_2026-09-18.csv</p>
                  <p className="text-xs text-slate-500 mt-0.5">Today at 10:42 AM • 2.4 MB</p>
                </div>
                <span className="text-xs font-medium text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded">Success</span>
              </li>
              <li className="p-4 flex justify-between items-center text-sm">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">monthly_report_august.pdf</p>
                  <p className="text-xs text-slate-500 mt-0.5">Sep 1, 2026 at 08:00 AM • 4.1 MB</p>
                </div>
                <span className="text-xs font-medium text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded">Auto-Sent</span>
              </li>
            </ul>
          </div>
        </div>

      </div>
    </div>
  )
}

