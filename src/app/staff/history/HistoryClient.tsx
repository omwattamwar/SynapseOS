"use client";

import { useEffect, useState, useMemo } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, getDocs } from "firebase/firestore";
import { 
  History, 
  CheckCircle, 
  Clock, 
  ShieldCheck, 
  Target, 
  ChevronRight, 
  AlertTriangle, 
  FileText, 
  ImageIcon, 
  User, 
  Calendar 
} from "lucide-react";
import Link from "next/link";
import { 
  getComplaintBeforeImageUrl, 
  getComplaintAfterImageUrl, 
  getStatusDisplay, 
  getAssignedTechnician 
} from "@/lib/complaint-utils";

type StatusTab = "all" | "verified" | "pending" | "active" | "escalated";

export default function HistoryClient({ uid }: { uid: string }) {
  const [authLoading, setAuthLoading] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<StatusTab>("all");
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
        console.warn("Failed to load locations in HistoryClient:", err);
      }
    };
    loadLocations();

    const q = query(
      collection(db, "complaints"),
      where("assigned_to", "==", uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as any));
        docs.sort((a, b) => {
          const tA = a.updated_at ? new Date(a.updated_at.toDate ? a.updated_at.toDate() : a.updated_at).getTime() : 0;
          const tB = b.updated_at ? new Date(b.updated_at.toDate ? b.updated_at.toDate() : b.updated_at).getTime() : 0;
          return tB - tA;
        });
        setJobs(docs);
        setJobsLoading(false);
      },
      (err) => {
        console.error("Jobs history query failed:", err.message);
        setErrorMsg("Failed to load history: " + err.message);
        setJobsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [uid]);

  // Status Tab filtering
  const statusFiltered = useMemo(() => {
    switch (activeTab) {
      case "verified":
        return jobs.filter((j) => j.status === "verified");
      case "pending":
        return jobs.filter((j) => j.status === "resolved_pending_verification" || j.status === "resolved");
      case "active":
        return jobs.filter((j) => ["assigned", "in_progress", "need_more_time"].includes(j.status));
      case "escalated":
        return jobs.filter((j) => j.status === "escalated");
      case "all":
      default:
        return jobs;
    }
  }, [jobs, activeTab]);

  // Time Range filtering
  const timeFiltered = useMemo(() => {
    const now = new Date();
    return statusFiltered.filter((job) => {
      const rawDate = job.updated_at || job.created_at;
      const d = rawDate ? new Date(rawDate.toDate ? rawDate.toDate() : rawDate) : new Date();
      if (timeRange === "TODAY") {
        return d.toDateString() === now.toDateString();
      }
      if (timeRange === "THIS_WEEK") {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        return d >= weekAgo;
      }
      if (timeRange === "THIS_MONTH") {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      return true; // ALL_TIME
    });
  }, [statusFiltered, timeRange]);

  // Overall metrics
  const completedJobs = jobs.filter((j) => j.status === "verified" || j.status === "resolved" || j.status === "resolved_pending_verification");
  const onTimeCount = completedJobs.filter((j) => {
    if (!j.sla_deadline) return true;
    const deadline = j.sla_deadline.toDate ? j.sla_deadline.toDate() : new Date(j.sla_deadline);
    const completedAt = j.resolved_at ? new Date(j.resolved_at) : (j.updated_at ? new Date(j.updated_at) : new Date());
    return completedAt <= deadline;
  }).length;
  const onTimeRate = completedJobs.length > 0 ? Math.round((onTimeCount / completedJobs.length) * 100) : 100;

  const tabCounts = {
    all: jobs.length,
    verified: jobs.filter((j) => j.status === "verified").length,
    pending: jobs.filter((j) => j.status === "resolved_pending_verification" || j.status === "resolved").length,
    active: jobs.filter((j) => ["assigned", "in_progress", "need_more_time"].includes(j.status)).length,
    escalated: jobs.filter((j) => j.status === "escalated").length,
  };

  if (authLoading || jobsLoading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 pb-12 animate-pulse p-4">
        <div className="h-10 w-48 bg-slate-200 dark:bg-slate-800 rounded"></div>
        <div className="h-24 w-full bg-slate-200 dark:bg-slate-800 rounded-xl mt-8"></div>
        <div className="h-64 w-full bg-slate-200 dark:bg-slate-800 rounded-xl mt-8"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12 p-4">
      {/* Page Header */}
      <div className="mb-4">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <History className="h-8 w-8 text-amber-600" />
          Job History &amp; Work Records
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Comprehensive audit trail of all assigned maintenance jobs, photographic evidence, and repair notes.
        </p>
      </div>

      {errorMsg ? (
        <div className="text-center py-12 text-red-500 font-semibold">{errorMsg}</div>
      ) : (
        <>
          {/* Metrics & Filter Bar */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            {/* Status Tabs */}
            <div className="flex space-x-1.5 overflow-x-auto w-full lg:w-auto pb-2 lg:pb-0">
              {[
                { id: "all", label: "All Jobs", count: tabCounts.all },
                { id: "verified", label: "Verified & Closed", count: tabCounts.verified },
                { id: "pending", label: "Awaiting Verif.", count: tabCounts.pending },
                { id: "active", label: "Active", count: tabCounts.active },
                { id: "escalated", label: "Escalated", count: tabCounts.escalated }
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as StatusTab)}
                  className={`px-3.5 py-2 text-xs font-bold rounded-xl whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    activeTab === t.id
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300 shadow-sm"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{t.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    activeTab === t.id ? "bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                  }`}>
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Time Filter & Summary KPIs */}
            <div className="flex flex-wrap items-center gap-6 w-full lg:w-auto shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-6 justify-between lg:justify-end">
              <div className="flex space-x-1">
                {[
                  { id: "TODAY", label: "Today" },
                  { id: "THIS_WEEK", label: "This Week" },
                  { id: "THIS_MONTH", label: "This Month" },
                  { id: "ALL_TIME", label: "All Time" }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTimeRange(t.id)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                      timeRange === t.id
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Completed</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white">{completedJobs.length}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">On-Time SLA</p>
                  <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 flex items-center justify-end gap-1">
                    {onTimeRate}%
                    {onTimeRate >= 90 && <Target className="h-4 w-4 inline text-emerald-600" />}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Jobs Listing */}
          {timeFiltered.length === 0 ? (
            <div className="text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-16 shadow-sm">
              <History className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-4" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">No jobs match this filter</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                No jobs found in {activeTab.toUpperCase()} status within the selected timeframe.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {timeFiltered.map((job) => {
                const locName = [locations[job.building_id], locations[job.floor_id], locations[job.room_id]].filter(Boolean).join(" > ") || job.location || "Campus Location";
                const statusInfo = getStatusDisplay(job.status);
                const techInfo = getAssignedTechnician(job);
                const beforePhoto = getComplaintBeforeImageUrl(job);
                const afterPhoto = getComplaintAfterImageUrl(job);

                const reportedDate = job.created_at ? new Date(job.created_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
                const completedDate = job.resolved_at ? new Date(job.resolved_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : (job.updated_at ? new Date(job.updated_at).toLocaleDateString([], { month: "short", day: "numeric" }) : null);
                const verifiedDate = job.verified_at ? new Date(job.verified_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : null;

                const notes = job.resolution_notes || job.resolutionNotes;
                const needTimeReason = job.need_more_time_reason || job.needMoreTimeReason;

                return (
                  <div
                    key={job.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 hover:border-amber-400 dark:hover:border-amber-500 transition-all group flex flex-col md:flex-row gap-5 items-start justify-between"
                  >
                    <div className="flex-1 space-y-3 w-full">
                      {/* Top Bar: Badges & ID */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-mono text-slate-400">#{job.id.substring(0, 8)}</span>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${statusInfo.badgeClass}`}>
                          {statusInfo.label}
                        </span>
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          job.ai_severity === "CRITICAL" ? "bg-red-100 text-red-700 dark:bg-red-900/40" :
                          job.ai_severity === "HIGH" ? "bg-orange-100 text-orange-700 dark:bg-orange-900/40" :
                          job.ai_severity === "MEDIUM" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40" :
                          "bg-blue-100 text-blue-700 dark:bg-blue-900/40"
                        }`}>
                          {job.ai_severity || "NORMAL"}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {job.category || "General Maintenance"}
                        </span>
                      </div>

                      {/* Location & Reported Date */}
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                          📍 {locName}
                        </span>
                        <span>
                          📅 Reported: {reportedDate}
                        </span>
                        {completedDate && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ✓ Completed: {completedDate}
                          </span>
                        )}
                        {verifiedDate && (
                          <span className="text-purple-600 dark:text-purple-400 font-semibold">
                            🛡 Verified: {verifiedDate}
                          </span>
                        )}
                      </div>

                      {/* Description */}
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {job.description || "No description provided."}
                      </p>

                      {/* Notes / Reason snippets */}
                      {needTimeReason && (
                        <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 text-xs text-orange-800 dark:text-orange-300">
                          <span className="font-bold">⏳ More Time Reason:</span> {needTimeReason}
                        </div>
                      )}

                      {notes && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white">📝 Repair Notes:</span> {notes}
                        </div>
                      )}

                      {/* Photo Thumbnails */}
                      <div className="flex items-center gap-4 pt-1">
                        {beforePhoto ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400 uppercase">Before:</span>
                            <img 
                              src={beforePhoto} 
                              alt="Before Repair" 
                              className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shadow-sm" 
                            />
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">No before photo</span>
                        )}

                        {afterPhoto ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-emerald-600 uppercase">After:</span>
                            <img 
                              src={afterPhoto} 
                              alt="After Repair" 
                              className="h-12 w-12 rounded-lg object-cover border border-emerald-300 dark:border-emerald-800 shadow-sm" 
                            />
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">After evidence pending</span>
                        )}
                      </div>
                    </div>

                    {/* View Job Link Button */}
                    <div className="shrink-0 w-full md:w-auto flex justify-end items-center mt-2 md:mt-0">
                      <Link
                        href={`/staff/jobs/${job.id}`}
                        className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-amber-600 hover:text-white dark:bg-slate-800 dark:hover:bg-amber-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all shadow-sm group-hover:bg-amber-600 group-hover:text-white"
                      >
                        <span>Open Job Detail</span>
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
