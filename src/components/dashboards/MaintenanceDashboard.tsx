"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, getDocs, getDoc, doc } from "firebase/firestore";
import { Clock, CheckCircle, FileText, AlertTriangle, ChevronRight, AlertCircle, HardHat, Activity } from "lucide-react";
import Link from "next/link";
import { calculateBreachProbability } from "@/lib/sla-predictor";

interface MaintenanceDashboardProps {
  uid?: string;
  initialName?: string;
}

export default function MaintenanceDashboard({ uid, initialName = "Technician" }: MaintenanceDashboardProps) {
  const [fullName, setFullName] = useState(initialName);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [atRiskJobs, setAtRiskJobs] = useState<any[]>([]);

  // 1. Fetch user profile if needed
  useEffect(() => {
    if (!uid) return;
    async function loadProfile() {
      try {
        const snap = await getDoc(doc(db, "profiles", uid!));
        if (snap.exists()) {
          const data = snap.data();
          if (data.full_name) setFullName(data.full_name);
        }
      } catch (err) {
        console.warn("Profile fetch error in MaintenanceDashboard:", err);
      }
    }
    loadProfile();
  }, [uid]);

  // 2. Load structural campus topology for human-readable room labels
  useEffect(() => {
    async function loadTopology() {
      try {
        const [bldgsSnap, floorsSnap, roomsSnap] = await Promise.all([
          getDocs(collection(db, "buildings")),
          getDocs(collection(db, "floors")),
          getDocs(collection(db, "rooms"))
        ]);
        const locMap: Record<string, string> = {};
        bldgsSnap.docs.forEach((d) => (locMap[d.id] = d.data().name));
        floorsSnap.docs.forEach((d) => (locMap[d.id] = d.data().name));
        roomsSnap.docs.forEach((d) => (locMap[d.id] = d.data().name));
        setLocations(locMap);
      } catch (err) {
        console.warn("Campus topology fetch error:", err);
      }
    }
    loadTopology();
  }, []);

  // 3. Set up REAL-TIME listener on assigned complaints
  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "complaints"),
      where("assigned_to", "==", uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data()
        } as any));

        setComplaints(docs);
        setLoading(false);

        // Async calculate SLA breach risks for active jobs
        const active = docs.filter((c) => ["assigned", "in_progress", "need_more_time"].includes(c.status));
        Promise.all(
          active.map(async (c) => {
            try {
              const probability = await calculateBreachProbability(c);
              return { ...c, probability };
            } catch {
              return { ...c, probability: 0 };
            }
          })
        ).then((withProb) => {
          const atRisk = withProb
            .filter((c) => c.probability > 70)
            .sort((a, b) => b.probability - a.probability);
          setAtRiskJobs(atRisk);
        });
      },
      (err) => {
        console.error("Maintenance complaints onSnapshot failed:", err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [uid]);

  const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  const nowTime = Date.now();

  // Dynamic live metric calculations
  const assignedToday = complaints.filter((c) => {
    const timestamp = c.assigned_at || c.assignedAt || c.created_at;
    return timestamp ? timestamp.startsWith(today) : false;
  }).length;

  const inProgress = complaints.filter((c) => c.status === "in_progress").length;
  const needMoreTime = complaints.filter((c) => c.status === "need_more_time").length;
  const pendingVerification = complaints.filter((c) => c.status === "resolved_pending_verification").length;

  const completedToday = complaints.filter((c) => {
    const isCompleted = ["resolved", "verified"].includes(c.status);
    const completedTimestamp = c.resolved_at || c.resolvedAt || c.updated_at;
    return isCompleted && completedTimestamp ? completedTimestamp.startsWith(today) : false;
  }).length;

  const overdueCount = complaints.filter((c) => {
    if (["resolved", "verified", "resolved_pending_verification"].includes(c.status)) return false;
    if (!c.sla_deadline) return false;
    return new Date(c.sla_deadline).getTime() < nowTime;
  }).length;

  // Priority Queue: active jobs sorted by urgency
  const activeJobs = complaints.filter((c) => ["assigned", "in_progress", "need_more_time"].includes(c.status));
  activeJobs.sort((a, b) => {
    const order: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    const aSev = order[(a.ai_severity || "").toUpperCase()] || 0;
    const bSev = order[(b.ai_severity || "").toUpperCase()] || 0;
    if (aSev !== bSev) return bSev - aSev;
    if (!a.sla_deadline) return 1;
    if (!b.sla_deadline) return -1;
    return new Date(a.sla_deadline).getTime() - new Date(b.sla_deadline).getTime();
  });
  const priorityQueue = activeJobs.slice(0, 5);

  // Recent Completions
  const completedJobs = complaints.filter((c) => ["resolved", "verified"].includes(c.status));
  completedJobs.sort((a, b) => {
    const timeA = new Date(a.resolved_at || a.updated_at || 0).getTime();
    const timeB = new Date(b.resolved_at || b.updated_at || 0).getTime();
    return timeB - timeA;
  });
  const recentCompletions = completedJobs.slice(0, 5);

  const todayDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric"
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12 p-4">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          Welcome back, {fullName}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Here&apos;s your live work summary for {todayDate}
        </p>
      </div>

      {/* SLA Warning Banner */}
      {atRiskJobs.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border-l-4 border-amber-500 rounded-r-lg p-4 shadow-sm mb-8">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-bold text-amber-800 dark:text-amber-400">
                ⚠️ SLA Risk Alert: {atRiskJobs.length} {atRiskJobs.length === 1 ? "Job" : "Jobs"} Nearing Breach
              </h3>
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                Prioritize critical and high-severity tickets to maintain campus SLA compliance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stats KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {/* Assigned Today */}
        <Link 
          href="/staff/jobs?filter=all"
          className="group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all cursor-pointer block"
        >
          <dt>
            <div className="absolute rounded-xl p-3 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
              <HardHat className="h-6 w-6" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">
              Assigned Today
            </p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-black text-slate-900 dark:text-white">{assignedToday}</p>
          </dd>
        </Link>

        {/* In Progress */}
        <Link 
          href="/staff/jobs?filter=progress"
          className="group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 hover:shadow-md transition-all cursor-pointer block"
        >
          <dt>
            <div className="absolute rounded-xl p-3 bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
              <Activity className="h-6 w-6" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">
              In Progress
            </p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-black text-slate-900 dark:text-white">{inProgress}</p>
            {needMoreTime > 0 && (
              <span className="ml-2 text-xs font-bold text-orange-600 dark:text-orange-400">
                (+{needMoreTime} paused)
              </span>
            )}
          </dd>
        </Link>

        {/* Pending Verification */}
        <Link 
          href="/staff/jobs?filter=pending_verification"
          className="group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800 hover:border-purple-400 dark:hover:border-purple-500 hover:shadow-md transition-all cursor-pointer block"
        >
          <dt>
            <div className="absolute rounded-xl p-3 bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
              <Clock className="h-6 w-6" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">
              Awaiting Verif.
            </p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-black text-slate-900 dark:text-white">{pendingVerification}</p>
          </dd>
        </Link>

        {/* Completed Today */}
        <Link 
          href="/staff/jobs?filter=completed"
          className="group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-sm border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer block"
        >
          <dt>
            <div className="absolute rounded-xl p-3 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
              <CheckCircle className="h-6 w-6" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">
              Completed Today
            </p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className="text-3xl font-black text-slate-900 dark:text-white">{completedToday}</p>
          </dd>
        </Link>

        {/* Overdue */}
        <Link 
          href="/staff/jobs?filter=overdue"
          className={`group relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-sm border hover:shadow-md transition-all cursor-pointer block ${
            overdueCount > 0 ? "border-red-300 dark:border-red-900/50 bg-red-50/20 hover:border-red-500" : "border-slate-200 dark:border-slate-800 hover:border-slate-400"
          }`}
        >
          <dt>
            <div className={`absolute rounded-xl p-3 group-hover:scale-105 transition-transform ${
              overdueCount > 0 ? "bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400" : "bg-slate-100 dark:bg-slate-800 text-slate-400"
            }`}>
              <AlertCircle className="h-6 w-6" />
            </div>
            <p className="ml-16 truncate text-sm font-semibold text-slate-500 dark:text-slate-400">
              Overdue
            </p>
          </dt>
          <dd className="ml-16 flex items-baseline mt-1">
            <p className={`text-3xl font-black ${overdueCount > 0 ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white"}`}>
              {overdueCount}
            </p>
          </dd>
        </Link>
      </div>

      {/* Main Grid: Priority Queue & Recent Completions */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Priority Queue */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-800 p-6 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Priority Queue</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Live jobs assigned to you</p>
            </div>
            <Link
              href="/staff/jobs"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 flex items-center gap-1"
            >
              <span>View All ({activeJobs.length})</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex-1">
            {priorityQueue.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center h-full">
                <FileText className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  No active jobs assigned yet
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  When an administrator assigns a complaint to you, it will appear dynamically here in real-time.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {priorityQueue.map((job) => {
                  const loc = job.location || [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" - ") || "Campus Location";
                  const deadline = job.sla_deadline ? new Date(job.sla_deadline).getTime() : 0;
                  const isOverdue = deadline > 0 && deadline < nowTime;

                  return (
                    <li key={job.id} className="p-5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <div className={`mt-0.5 rounded-xl p-2.5 shrink-0 ${
                            job.ai_severity === "CRITICAL" ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400" :
                            job.ai_severity === "HIGH" ? "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400" :
                            job.ai_severity === "MEDIUM" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400" :
                            "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400"
                          }`}>
                            <AlertTriangle className="h-5 w-5" />
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                job.ai_severity === "CRITICAL" ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400" :
                                job.ai_severity === "HIGH" ? "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400" :
                                job.ai_severity === "MEDIUM" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400" :
                                "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400"
                              }`}>
                                {job.ai_severity || "NORMAL"}
                              </span>
                              <span className="text-xs font-mono text-slate-400">#{job.id.substring(0, 8)}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                job.status === "in_progress" 
                                  ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              }`}>
                                {job.status}
                              </span>
                            </div>

                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {job.category || "Maintenance Task"}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                              {loc}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0">
                          {deadline > 0 ? (
                            <div className={`flex items-center text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                              isOverdue 
                                ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50" 
                                : "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                            }`}>
                              <Clock className={`mr-1.5 h-3.5 w-3.5 ${isOverdue ? "text-red-500 animate-pulse" : "text-slate-400"}`} />
                              <span>{isOverdue ? "OVERDUE" : new Date(deadline).toLocaleDateString([], { month: "short", day: "numeric" })}</span>
                            </div>
                          ) : null}

                          <Link
                            href={`/staff/jobs/${job.id}`}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                          >
                            <span>View Job</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Recent Completions */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-800 p-6 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Completions</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Resolved & verified jobs</p>
            </div>
            <Link
              href="/staff/history"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 flex items-center gap-1"
            >
              <span>History</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex-1">
            {recentCompletions.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center h-full">
                <CheckCircle className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                  No completed jobs yet
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Jobs you complete and resolve will appear in this log.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentCompletions.map((job) => {
                  const loc = job.location || [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" - ") || "Campus Location";
                  const resolvedDate = job.resolved_at || job.resolvedAt || job.updated_at;

                  return (
                    <li key={job.id} className="p-5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 shrink-0">
                            <CheckCircle className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {job.category}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                              {loc}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            job.status === "verified"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300"
                          }`}>
                            {job.status === "verified" ? "Verified" : "Resolved"}
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-1">
                            {resolvedDate ? new Date(resolvedDate).toLocaleDateString() : "Recently"}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
