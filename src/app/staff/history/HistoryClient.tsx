"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, getDocs } from "firebase/firestore";
import { History, CheckCircle, Clock, ShieldCheck, Target, ChevronRight } from "lucide-react"
import Link from "next/link"

export default function HistoryClient({ uid }: { uid: string }) {
  const [authLoading, setAuthLoading] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const [timeRange, setTimeRange] = useState("THIS_MONTH");
  const [locations, setLocations] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!uid) {
      setErrorMsg("Not logged in");
      setJobsLoading(false);
      return;
    }

    setJobsLoading(true);

    const loadLocations = async () => {
      const [bldgsSnap, floorsSnap, roomsSnap] = await Promise.all([
        getDocs(collection(db, 'buildings')),
        getDocs(collection(db, 'floors')),
        getDocs(collection(db, 'rooms'))
      ]);
      const locMap: Record<string, string> = {};
      bldgsSnap.docs.forEach(d => locMap[d.id] = d.data().name);
      floorsSnap.docs.forEach(d => locMap[d.id] = d.data().name);
      roomsSnap.docs.forEach(d => locMap[d.id] = d.data().name);
      setLocations(locMap);
    };
    loadLocations().catch(console.error);

    const q = query(
      collection(db, "complaints"),
      where("assigned_to", "==", uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const allDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
        const docs = allDocs.filter(d => ['resolved', 'verified'].includes(d.status));
        docs.sort((a, b) => {
          const tA = a.updated_at ? new Date(a.updated_at.toDate ? a.updated_at.toDate() : a.updated_at).getTime() : 0;
          const tB = b.updated_at ? new Date(b.updated_at.toDate ? b.updated_at.toDate() : b.updated_at).getTime() : 0;
          return tB - tA;
        });
        setJobs(docs);
        setJobsLoading(false);
      },
      (err) => {
        console.error("Jobs query failed:", err.message);
        setErrorMsg("Failed to load history: " + err.message);
        setJobsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [uid]);

  const filtered = jobs.filter(job => {
    const d = job.updated_at ? new Date(job.updated_at.toDate ? job.updated_at.toDate() : job.updated_at) : new Date();
    const now = new Date();
    if (timeRange === "TODAY") {
      return d.toDateString() === now.toDateString();
    }
    if (timeRange === "THIS_WEEK") {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return d > weekAgo;
    }
    if (timeRange === "THIS_MONTH") {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    return true;
  });

  const onTimeCount = filtered.filter(j => {
    if (!j.sla_deadline) return true;
    const deadline = j.sla_deadline.toDate ? j.sla_deadline.toDate() : new Date(j.sla_deadline);
    const completedAt = j.updated_at ? (j.updated_at.toDate ? j.updated_at.toDate() : new Date(j.updated_at)) : new Date();
    return completedAt <= deadline;
  }).length;

  const onTimeRate = filtered.length > 0 ? Math.round((onTimeCount / filtered.length) * 100) : 0;
  
  if (authLoading || jobsLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-10 w-48 bg-slate-200 dark:bg-slate-800 rounded"></div>
        <div className="h-24 w-full bg-slate-200 dark:bg-slate-800 rounded-xl mt-8"></div>
        <div className="h-64 w-full bg-slate-200 dark:bg-slate-800 rounded-xl mt-8"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <History className="h-8 w-8 text-amber-600" />
          Job History
        </h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">Review your past completed and verified tasks.</p>
      </div>

      {errorMsg ? (
        <div className="text-center py-12 text-red-500 font-semibold">{errorMsg}</div>
      ) : (
        <>
          <div className="bg-white dark:bg-slate-800 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex space-x-2 w-full md:w-auto overflow-x-auto">
              {[
                { id: "TODAY", label: "Today" },
                { id: "THIS_WEEK", label: "This Week" },
                { id: "THIS_MONTH", label: "This Month" },
                { id: "ALL_TIME", label: "All Time" }
              ].map(t => (
                <button
                  key={t.id}
                  onClick={() => setTimeRange(t.id)}
                  className={`px-4 py-2 text-sm font-medium rounded-md whitespace-nowrap transition-colors
                    ${timeRange === t.id 
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400' 
                      : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-8 w-full md:w-auto shrink-0 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-700 pt-4 md:pt-0 md:pl-8">
              <div className="text-center">
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">Completed</p>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{filtered.length}</div>
              </div>
              <div className="text-center">
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">On-Time Rate</p>
                <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1">
                  {onTimeRate}%
                  {onTimeRate >= 90 ? <Target className="h-5 w-5" /> : null}
                </div>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
             <div className="text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-16 shadow-sm">
               <History className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 outline outline-1 outline-slate-200 dark:outline-slate-700 rounded-full p-2 mb-4" />
               <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">No history found</h3>
               <p className="text-slate-500 dark:text-slate-400">You haven't completed any jobs in this time range.</p>
             </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
              <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                {filtered.map(job => {
                  const locName = [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" > ");
                  const isVerified = job.status === 'verified';
                  const completedAt = job.updated_at ? (job.updated_at.toDate ? job.updated_at.toDate() : new Date(job.updated_at)) : new Date();
                  
                  return (
                    <li key={job.id} className="hover:bg-slate-50 dark:hover:bg-slate-750 transition-colors group">
                      <Link href={`/staff/jobs/${job.id}`} className="block p-5 sm:p-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-2">
                              <span className="text-sm font-mono text-slate-400 shrink-0">#{job.id.substring(0,8)}</span>
                              <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">{job.category}</h4>
                              {isVerified ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                                  <ShieldCheck className="h-3 w-3" /> Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                                  <CheckCircle className="h-3 w-3" /> Resolved
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-1 mb-2">{job.description}</p>
                            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                              <span className="font-medium bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">
                                {locName || "Unknown Location"}
                              </span>
                              <span className="flex items-center">
                                <Clock className="mr-1 h-3.5 w-3.5" /> 
                                Completed: {completedAt.toLocaleString([], {month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit'})}
                              </span>
                            </div>
                          </div>
                          
                          <div className="shrink-0 flex items-center justify-between sm:justify-end">
                            <span className={`text-sm font-bold ${
                              job.ai_severity === 'CRITICAL' ? 'text-red-600 dark:text-red-400' :
                              job.ai_severity === 'HIGH' ? 'text-orange-600 dark:text-orange-400' :
                              job.ai_severity === 'MEDIUM' ? 'text-amber-600 dark:text-amber-400' :
                              'text-blue-600 dark:text-blue-400'
                            }`}>
                              {job.ai_severity || 'UNRATED'}
                            </span>
                            <ChevronRight className="ml-4 h-5 w-5 text-slate-400 group-hover:text-amber-500 transition-colors" />
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}

