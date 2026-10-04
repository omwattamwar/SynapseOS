"use client";

import { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, getDocs } from "firebase/firestore";
import { FileText, Search, ArrowRight, Clock, AlertTriangle, ShieldCheck, CheckCircle, HardHat } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { getStatusDisplay, getAssignedTechnician } from "@/lib/complaint-utils";

export default function ComplaintsClient({ uid }: { uid: string }) {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");

  // Location caches
  const [locations, setLocations] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }

    // Load locations cache once
    async function loadLocations() {
      try {
        const bldgsSnap = await getDocs(collection(db, 'buildings'));
        const floorsSnap = await getDocs(collection(db, 'floors'));
        const roomsSnap = await getDocs(collection(db, 'rooms'));

        const locMap: Record<string, string> = {};
        bldgsSnap.docs.forEach(b => locMap[b.id] = b.data().name);
        floorsSnap.docs.forEach(f => locMap[f.id] = f.data().name);
        roomsSnap.docs.forEach(r => locMap[r.id] = r.data().name);
        setLocations(locMap);
      } catch (err) {
        console.error("Failed to load locations", err);
      }
    }
    loadLocations();

    // Real-time onSnapshot query for user's complaints
    const q = query(collection(db, 'complaints'), where('user_id', '==', uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setComplaints(docs);
      setLoading(false);
    }, (err) => {
      console.error("Complaints real-time listener error:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [uid]);

  // Apply Search & Filters
  let filtered = complaints.filter(c => {
    if (filter !== "ALL") {
      if (filter === "submitted") {
        if (c.status !== "submitted" && c.status !== "open") return false;
      } else if (filter === "resolved") {
        if (c.status !== "resolved" && c.status !== "resolved_pending_verification" && c.status !== "verified") return false;
      } else if (c.status !== filter) {
        return false;
      }
    }

    if (search) {
      const s = search.toLowerCase();
      return (
        c.id?.toLowerCase().includes(s) || 
        c.category?.toLowerCase().includes(s) || 
        c.description?.toLowerCase().includes(s)
      );
    }
    return true;
  });

  // Apply Sort
  filtered.sort((a, b) => {
    if (sort === "NEWEST") return (b.created_at ? new Date(b.created_at).getTime() : 0) - (a.created_at ? new Date(a.created_at).getTime() : 0);
    if (sort === "OLDEST") return (a.created_at ? new Date(a.created_at).getTime() : 0) - (b.created_at ? new Date(b.created_at).getTime() : 0);
    if (sort === "SEVERITY") {
      const order = { 'CRITICAL': 4, 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1 };
      return (order[b.ai_severity as keyof typeof order] || 0) - (order[a.ai_severity as keyof typeof order] || 0);
    }
    if (sort === "DEADLINE") {
      if (!a.sla_deadline) return 1;
      if (!b.sla_deadline) return -1;
      return new Date(a.sla_deadline).getTime() - new Date(b.sla_deadline).getTime();
    }
    return 0;
  });

  // Counts
  const counts = {
    ALL: complaints.length,
    submitted: complaints.filter(c => c.status === 'submitted' || c.status === 'open').length,
    assigned: complaints.filter(c => c.status === 'assigned').length,
    in_progress: complaints.filter(c => c.status === 'in_progress').length,
    need_more_time: complaints.filter(c => c.status === 'need_more_time').length,
    resolved: complaints.filter(c => c.status === 'resolved' || c.status === 'resolved_pending_verification' || c.status === 'verified').length,
  };

  const tabs = [
    { id: "ALL", label: "All" },
    { id: "submitted", label: "Submitted" },
    { id: "assigned", label: "Assigned" },
    { id: "in_progress", label: "Under Maintenance" },
    { id: "need_more_time", label: "Need More Time" },
    { id: "resolved", label: "Resolved & Verified" },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">
      <PageHeader 
        title="My Complaints" 
        subtitle="Track all your submitted complaints, live maintenance progress, and completion photos." 
      />

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
        
        {/* Tabs */}
        <div className="flex space-x-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap flex items-center transition-colors
                ${filter === tab.id 
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400' 
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200'}`}
            >
              {tab.label} <span className={`ml-1.5 text-[11px] py-0.5 px-1.5 rounded-full ${filter === tab.id ? 'bg-blue-200 dark:bg-blue-800' : 'bg-slate-200 dark:bg-slate-700'}`}>{counts[tab.id as keyof typeof counts] || 0}</span>
            </button>
          ))}
        </div>

        {/* Search & Sort */}
        <div className="flex gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <Search className="h-4 w-4 text-slate-400" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search complaints..."
              className="block w-full rounded-lg border-0 py-1.5 pl-9 text-slate-900 dark:text-white dark:bg-slate-900 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-inset focus:ring-blue-600 sm:text-xs"
            />
          </div>
          
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="block rounded-lg border-0 py-1.5 pl-3 pr-8 text-slate-900 dark:text-white dark:bg-slate-900 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-xs"
          >
            <option value="NEWEST">Newest First</option>
            <option value="OLDEST">Oldest First</option>
            <option value="SEVERITY">Highest Severity</option>
            <option value="DEADLINE">Deadline Soonest</option>
          </select>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading complaints...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-16 shadow-sm">
          <FileText className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 outline outline-1 outline-slate-200 dark:outline-slate-700 rounded-full p-2 mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">No complaints found</h3>
          <p className="text-slate-500 dark:text-slate-400 mb-6 max-w-md mx-auto text-sm">
            {search || filter !== "ALL" 
              ? "Try adjusting your search or filter to find what you're looking for." 
              : "You haven't raised any complaints yet. Your reported issues will appear here."}
          </p>
          {(search || filter !== "ALL") ? (
            <button onClick={() => { setSearch(""); setFilter("ALL"); }} className="text-blue-600 hover:text-blue-500 font-semibold text-sm">
              Clear all filters
            </button>
          ) : (
            <Link href="/dashboard/raise-complaint" className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-colors">
              Raise a Complaint
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(c => {
            const locName = [locations[c.building_id], locations[c.floor_id], locations[c.room_id]].filter(Boolean).join(" > ") || c.location || c.building || "Campus Facility";
            const statusInfo = getStatusDisplay(c.status);
            const tech = getAssignedTechnician(c);
            
            return (
              <div key={c.id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col hover:shadow-md transition-shadow">
                <div className="p-5 flex-1">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${statusInfo.badgeClass}`}>
                        {statusInfo.label}
                      </span>
                      {c.pointsAwarded > 0 && (
                        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400 border border-amber-300 dark:border-amber-700">
                          +{c.pointsAwarded} CC
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 font-mono">#{c.id.substring(0,8)}</span>
                  </div>
                  
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
                    {c.category || "General Issue"}
                  </h3>
                  
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-4 h-9">
                    {c.description || "No description provided"}
                  </p>
                  
                  <div className="space-y-1.5 text-xs">
                    {locName && (
                      <div className="flex items-center text-slate-600 dark:text-slate-400">
                        <span className="font-semibold mr-2 w-16 shrink-0">Location:</span>
                        <span className="truncate">{locName}</span>
                      </div>
                    )}
                    {tech.isAssigned ? (
                      <div className="flex items-center text-amber-700 dark:text-amber-400">
                        <span className="font-semibold mr-2 w-16 shrink-0">Technician:</span>
                        <span className="truncate font-medium">{tech.name}</span>
                      </div>
                    ) : (
                      <div className="flex items-center text-slate-500 dark:text-slate-400">
                        <span className="font-semibold mr-2 w-16 shrink-0">Technician:</span>
                        <span className="truncate italic">Waiting for Admin Assignment</span>
                      </div>
                    )}
                    <div className="flex items-center text-slate-600 dark:text-slate-400">
                      <span className="font-semibold mr-2 w-16 shrink-0">Severity:</span>
                      <span className={`
                        ${c.ai_severity === 'CRITICAL' ? 'text-red-600 dark:text-red-400 font-bold' : ''}
                        ${c.ai_severity === 'HIGH' ? 'text-orange-600 dark:text-orange-400 font-bold' : ''}
                        ${['CRITICAL', 'HIGH'].includes(c.ai_severity) ? '' : 'text-slate-600 dark:text-slate-400 font-medium'}
                      `}>{c.ai_severity || 'LOW'}</span>
                    </div>
                    <div className="flex items-center text-slate-600 dark:text-slate-400">
                      <span className="font-semibold mr-2 w-16 shrink-0">Reported:</span>
                      <span>{c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</span>
                    </div>
                  </div>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-900/50 p-4 border-t border-slate-200 dark:border-slate-700">
                  <Link href={`/dashboard/complaints/${c.id}`} className="w-full inline-flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-900 dark:text-white ring-1 ring-inset ring-slate-300 dark:ring-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                    View Details
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
