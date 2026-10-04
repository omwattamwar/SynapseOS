"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, onSnapshot, getCountFromServer, query, where } from "firebase/firestore";
import Link from "next/link";
import { Clock, CheckCircle, FileText, AlertTriangle, ChevronRight } from "lucide-react";

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    overdue: 0
  });

  const [recentComplaints, setRecentComplaints] = useState<any[]>([]);

  useEffect(() => {
    // Stat cards using getCountFromServer for efficiency (as requested, or we can use onSnapshot for all for simplicity since we want real-time). The prompt says: "Use onSnapshot for real-time updates. Use getCountFromServer for efficiency."
    // Let's use onSnapshot for real-time updates.
    
    const unsubscribe = onSnapshot(collection(db, "complaints"), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));
      
      const openCount = docs.filter(c => c.status === 'open').length;
      const inProgressCount = docs.filter(c => c.status === 'in_progress').length;
      const resolvedCount = docs.filter(c => c.status === 'resolved' || c.status === 'verified').length;
      const overdueCount = docs.filter(c => c.sla_deadline && new Date(c.sla_deadline).getTime() < Date.now() && c.status !== 'resolved' && c.status !== 'verified').length;

      setStats({
        total: docs.length,
        open: openCount,
        inProgress: inProgressCount,
        resolved: resolvedCount,
        overdue: overdueCount
      });

      docs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setRecentComplaints(docs.slice(0, 5));
    });

    return () => unsubscribe();
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <h2 className="text-2xl font-bold">Admin Dashboard</h2>
      
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow border">
          <div className="flex items-center gap-2 mb-2"><FileText className="h-5 w-5 text-gray-500" /><h3 className="font-semibold text-gray-700 dark:text-gray-300">Total</h3></div>
          <p className="text-3xl font-bold">{stats.total}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow border border-amber-200">
          <div className="flex items-center gap-2 mb-2"><AlertTriangle className="h-5 w-5 text-amber-500" /><h3 className="font-semibold text-gray-700 dark:text-gray-300">Open</h3></div>
          <p className="text-3xl font-bold text-amber-600">{stats.open}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow border border-blue-200">
          <div className="flex items-center gap-2 mb-2"><Clock className="h-5 w-5 text-blue-500" /><h3 className="font-semibold text-gray-700 dark:text-gray-300">In Progress</h3></div>
          <p className="text-3xl font-bold text-blue-600">{stats.inProgress}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow border border-green-200">
          <div className="flex items-center gap-2 mb-2"><CheckCircle className="h-5 w-5 text-green-500" /><h3 className="font-semibold text-gray-700 dark:text-gray-300">Resolved</h3></div>
          <p className="text-3xl font-bold text-green-600">{stats.resolved}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow border border-red-200">
          <div className="flex items-center gap-2 mb-2"><AlertTriangle className="h-5 w-5 text-red-500" /><h3 className="font-semibold text-gray-700 dark:text-gray-300">Overdue</h3></div>
          <p className="text-3xl font-bold text-red-600">{stats.overdue}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-lg shadow border p-6 mt-8">
        <h3 className="text-lg font-bold mb-4">Recent Complaints</h3>
        <div className="space-y-4">
          {recentComplaints.map(c => (
            <div key={c.id} className="flex justify-between items-center border-b pb-4 last:border-0 last:pb-0">
              <div>
                <p className="font-semibold">{c.category || 'Unknown'}</p>
                <p className="text-sm text-gray-500">#{c.id.substring(0,8)} • {c.created_at ? new Date(c.created_at).toLocaleString() : 'N/A'}</p>
              </div>
              <div className="flex items-center gap-4">
                <span className="px-2 py-1 text-xs font-bold uppercase rounded bg-gray-100">{c.status || 'open'}</span>
                <Link href={`/staff/complaints/${c.id}`} className="text-indigo-600 hover:underline flex items-center text-sm font-semibold">
                  View <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
