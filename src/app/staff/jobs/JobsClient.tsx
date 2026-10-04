"use client";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, getDocs } from "firebase/firestore";
import { ClipboardList, Search, ChevronRight, Clock, AlertTriangle, CheckCircle } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation";
import { getStatusDisplay } from "@/lib/complaint-utils";

export default function JobsClient({ uid }: { uid: string }) {
  const searchParams = useSearchParams();
  const filterParam = searchParams?.get("filter");

  const [authLoading, setAuthLoading] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<'all' | 'high' | 'progress' | 'need_time' | 'pending_verification' | 'overdue' | 'completed'>(
    (filterParam as any) || 'all'
  );
  const [sort, setSort] = useState("PRIORITY");
  const [locations, setLocations] = useState<Record<string, string>>({});

  useEffect(() => {
    const f = searchParams?.get("filter");
    if (f && ['all', 'high', 'progress', 'need_time', 'pending_verification', 'overdue', 'completed'].includes(f)) {
      setActiveFilter(f as any);
    }
  }, [searchParams]);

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
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
        setJobs(docs);
        setJobsLoading(false);
      },
      (err) => {
        console.error("Jobs query failed:", err.message);
        setErrorMsg("Failed to load jobs: " + err.message);
        setJobsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [uid]);

  const now = new Date();
  
  const isOverdue = (job: any) => {
    if (!job.sla_deadline) return false;
    const deadline = typeof job.sla_deadline === 'string' ? new Date(job.sla_deadline) : (job.sla_deadline.toDate ? job.sla_deadline.toDate() : new Date());
    return deadline < now && !['resolved', 'verified', 'resolved_pending_verification'].includes(job.status);
  };

  const filteredJobs = jobs.filter(job => {
    const deadline = job.sla_deadline ? (typeof job.sla_deadline === 'string' ? new Date(job.sla_deadline) : (job.sla_deadline.toDate ? job.sla_deadline.toDate() : new Date())) : new Date();
    
    let matchFilter = true;
    switch (activeFilter) {
      case 'high':
        matchFilter = job.ai_severity === 'HIGH' || job.ai_severity === 'CRITICAL';
        break;
      case 'progress':
        matchFilter = job.status === 'in_progress';
        break;
      case 'need_time':
        matchFilter = job.status === 'need_more_time';
        break;
      case 'pending_verification':
        matchFilter = job.status === 'resolved_pending_verification';
        break;
      case 'overdue':
        matchFilter = deadline < now && !['resolved', 'verified', 'resolved_pending_verification'].includes(job.status);
        break;
      case 'completed':
        matchFilter = job.status === 'resolved' || job.status === 'verified';
        break;
      default:
        matchFilter = true;
    }

    let matchSearch = true;
    if (search) {
      const q = search.toLowerCase();
      const locName = [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" > ").toLowerCase();
      matchSearch = job.id.toLowerCase().includes(q) || (job.category || "").toLowerCase().includes(q) || locName.includes(q);
    }
    
    return matchFilter && matchSearch;
  });

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    if (sort === "PRIORITY") {
      const p = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
      return (p[b.ai_severity as keyof typeof p] || 0) - (p[a.ai_severity as keyof typeof p] || 0);
    }
    if (sort === "DEADLINE") {
      const dA = a.sla_deadline ? new Date(a.sla_deadline.toDate ? a.sla_deadline.toDate() : a.sla_deadline).getTime() : 0;
      const dB = b.sla_deadline ? new Date(b.sla_deadline.toDate ? b.sla_deadline.toDate() : b.sla_deadline).getTime() : 0;
      return dA - dB;
    }
    if (sort === "OVERDUE") {
      if (isOverdue(a) && !isOverdue(b)) return -1;
      if (!isOverdue(a) && isOverdue(b)) return 1;
      return 0;
    }
    // NEWEST
    const tA = a.created_at ? new Date(a.created_at.toDate ? a.created_at.toDate() : a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at.toDate ? b.created_at.toDate() : b.created_at).getTime() : 0;
    return tB - tA;
  });

  const tabs = [
    { id: "all", label: "All" },
    { id: "high", label: "High Priority" },
    { id: "progress", label: "In Progress" },
    { id: "need_time", label: "Need More Time" },
    { id: "pending_verification", label: "Awaiting Verification" },
    { id: "overdue", label: "Overdue" },
    { id: "completed", label: "Completed & Verified" }
  ] as const;

  if (authLoading || jobsLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-10 w-48 bg-slate-200 dark:bg-slate-800 rounded"></div>
        <div className="h-16 w-full bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mt-8">
          {[1,2,3,4,5,6].map(i => (
             <div key={i} className="h-48 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Assigned Jobs</h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">Manage and update your assigned maintenance tasks.</p>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
        
        {/* Tabs */}
        <div className="flex space-x-1 overflow-x-auto w-full lg:w-auto">
          {tabs.map(tab => {
            let count = 0;
            if (tab.id === 'all') count = jobs.length;
            else if (tab.id === 'high') count = jobs.filter(j => j.ai_severity === 'HIGH' || j.ai_severity === 'CRITICAL').length;
            else if (tab.id === 'progress') count = jobs.filter(j => j.status === 'in_progress').length;
            else if (tab.id === 'need_time') count = jobs.filter(j => j.status === 'need_more_time').length;
            else if (tab.id === 'overdue') count = jobs.filter(j => isOverdue(j)).length;
            else if (tab.id === 'completed') count = jobs.filter(j => j.status === 'resolved' || j.status === 'verified').length;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveFilter(tab.id as any)}
                className={`px-3 py-1.5 text-sm font-medium rounded-md whitespace-nowrap flex items-center transition-colors
                  ${activeFilter === tab.id 
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400' 
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200'}`}
              >
                {tab.label} <span className={`ml-2 text-xs py-0.5 px-2 rounded-full ${activeFilter === tab.id ? 'bg-amber-200 dark:bg-amber-800' : 'bg-slate-200 dark:bg-slate-700'}`}>{count}</span>
              </button>
            )
          })}
        </div>

        {/* Search & Sort */}
        <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, location..."
              className="block w-full rounded-md border-0 py-1.5 pl-10 text-slate-900 dark:text-white dark:bg-slate-900 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-inset focus:ring-amber-600 sm:text-sm sm:leading-6"
            />
          </div>
          
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="block w-full sm:w-48 rounded-md border-0 py-1.5 pl-3 pr-10 text-slate-900 dark:text-white dark:bg-slate-900 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-amber-600 sm:text-sm sm:leading-6"
          >
            <option value="PRIORITY">Priority (High to Low)</option>
            <option value="NEWEST">Newest First</option>
            <option value="DEADLINE">Deadline Soonest</option>
            <option value="OVERDUE">Overdue First</option>
          </select>
        </div>
      </div>

      {/* Grid */}
      {errorMsg ? (
        <div className="text-center py-12 text-red-500 font-semibold">{errorMsg}</div>
      ) : sortedJobs.length === 0 ? (
        <div className="text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-16 shadow-sm">
          <ClipboardList className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 outline outline-1 outline-slate-200 dark:outline-slate-700 rounded-full p-2 mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">No jobs assigned</h3>
          <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {search || activeFilter !== "all" 
              ? "You don't have any jobs matching the current filter." 
              : "Jobs will appear here once you are assigned."}
          </p>
          {(search || activeFilter !== "all") && (
            <button onClick={() => { setSearch(""); setActiveFilter("all"); }} className="text-amber-600 hover:text-amber-500 font-semibold text-sm mt-4">
              Clear all filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {sortedJobs.map(job => {
            const locName = [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" > ")
            const overdue = isOverdue(job)
            const isPendingVerification = job.status === 'resolved_pending_verification'
            const isCompleted = ['resolved', 'verified'].includes(job.status)
            const statusInfo = getStatusDisplay(job.status)
            
            return (
              <div key={job.id} className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col hover:border-amber-400 dark:hover:border-amber-500 transition-colors">
                <div className="p-5 flex-1">
                  <div className="flex justify-between items-start mb-4">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase
                      ${job.ai_severity === 'CRITICAL' ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-400' : ''}
                      ${job.ai_severity === 'HIGH' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-400' : ''}
                      ${job.ai_severity === 'MEDIUM' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400' : ''}
                      ${job.ai_severity === 'LOW' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' : ''}
                      ${!job.ai_severity ? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300' : ''}
                    `}>
                      {job.ai_severity || 'UNRATED'}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">#{job.id.substring(0,8)}</span>
                  </div>
                  
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                    {job.category}
                  </h3>
                  
                  <div className="space-y-3 text-xs">
                    <div className="flex items-start text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-2 rounded-md">
                      <span className="font-semibold mr-2 shrink-0">Loc:</span>
                      <span className="break-words">{locName || "Unknown"}</span>
                    </div>
                    
                    {isPendingVerification ? (
                      <div className="flex items-center p-2 rounded-md border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-900/50 font-bold">
                        <Clock className="mr-2 h-4 w-4" />
                        AWAITING VERIFICATION
                      </div>
                    ) : isCompleted ? (
                      <div className="flex items-center p-2 rounded-md border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-900/50 font-bold">
                        <CheckCircle className="mr-2 h-4 w-4" />
                        COMPLETED & VERIFIED
                      </div>
                    ) : (
                      <div className={`flex items-center p-2 rounded-md border ${overdue ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/50 font-bold' : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900/50 dark:text-slate-400 dark:border-slate-800'}`}>
                        <Clock className={`mr-2 h-4 w-4 ${overdue ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`} />
                        {overdue ? 'SLA OVERDUE' : `Deadline: ${job.sla_deadline ? new Date(job.sla_deadline.toDate ? job.sla_deadline.toDate() : job.sla_deadline).toLocaleString([], {month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit'}) : 'None'}`}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-slate-500 pt-1">
                      <span className="font-medium">Status:</span>
                      <span className={`font-semibold px-2 py-0.5 rounded text-[11px] ${statusInfo.badgeClass}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  <Link href={`/staff/jobs/${job.id}`} className="w-full inline-flex items-center justify-center rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 transition-colors">
                    View Job <ChevronRight className="ml-2 h-4 w-4" />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

