"use client";
import { useState, useEffect, useMemo } from "react";
import { db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import Link from "next/link";
import { Search, Filter, RefreshCw, Building2, Tag, CheckCircle2, AlertCircle, Clock, HardHat, ShieldCheck } from "lucide-react";
import { getStatusDisplay, getAssignedTechnician } from "@/lib/complaint-utils";

export default function LiveComplaintFeed() {
  const [allComplaints, setAllComplaints] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "complaints"), (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      docs.sort((a, b) => {
        const aTime = a.created_at?.toMillis?.() || new Date(a.created_at || 0).getTime();
        const bTime = b.created_at?.toMillis?.() || new Date(b.created_at || 0).getTime();
        return bTime - aTime;
      });
      setAllComplaints(docs);
    }, (error) => {
      console.error("Complaints query failed:", error.message);
    });
    return () => unsubscribe();
  }, []);

  // Unique categories and buildings from live data
  const categories = useMemo(() => {
    const set = new Set<string>();
    allComplaints.forEach(c => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set).sort();
  }, [allComplaints]);

  const buildings = useMemo(() => {
    const set = new Set<string>();
    allComplaints.forEach(c => {
      const b = c.building || c.building_id;
      if (b) set.add(b);
    });
    return Array.from(set).sort();
  }, [allComplaints]);

  // Counts for summary chips
  const counts = useMemo(() => {
    return {
      total: allComplaints.length,
      submitted: allComplaints.filter(c => c.status === 'submitted' || c.status === 'open').length,
      assigned: allComplaints.filter(c => c.status === 'assigned').length,
      in_progress: allComplaints.filter(c => c.status === 'in_progress').length,
      need_more_time: allComplaints.filter(c => c.status === 'need_more_time').length,
      pending_verification: allComplaints.filter(c => c.status === 'resolved_pending_verification' || c.status === 'resolved').length,
      verified: allComplaints.filter(c => c.status === 'verified').length,
      escalated: allComplaints.filter(c => c.status === 'escalated').length,
      spam: allComplaints.filter(c => c.status === 'spam').length,
      critical: allComplaints.filter(c => c.ai_severity === 'CRITICAL').length,
    };
  }, [allComplaints]);

  const filteredComplaints = allComplaints.filter(c => {
    // Status filter
    if (statusFilter !== 'all') {
      if (statusFilter === 'submitted') {
        if (c.status !== 'submitted' && c.status !== 'open') return false;
      } else if (statusFilter === 'pending_verification') {
        if (c.status !== 'resolved_pending_verification' && c.status !== 'resolved') return false;
      } else if (statusFilter === 'verified') {
        if (c.status !== 'verified') return false;
      } else if (c.status !== statusFilter) {
        return false;
      }
    }

    // Category filter
    if (categoryFilter !== 'all' && c.category !== categoryFilter) {
      return false;
    }

    // Building filter
    if (buildingFilter !== 'all') {
      const b = c.building || c.building_id || '';
      if (b !== buildingFilter) return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = c.id?.toLowerCase().includes(q);
      const matchCat = c.category?.toLowerCase().includes(q);
      const matchDesc = c.description?.toLowerCase().includes(q);
      const matchLoc = c.location?.toLowerCase().includes(q);
      const matchUser = c.user_name?.toLowerCase().includes(q) || c.user_email?.toLowerCase().includes(q);
      if (!matchId && !matchCat && !matchDesc && !matchLoc && !matchUser) {
        return false;
      }
    }

    return true;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12 p-4">
      {/* Header and Live indicator */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admin Complaints Console</h1>
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Synced
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time campus infrastructure complaints with multi-dimensional filtering &amp; maintenance dispatch
          </p>
        </div>

        {/* Metric summary badges */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-3 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
            Total: <strong>{counts.total}</strong>
          </span>
          <span className="px-3 py-1 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium">
            Submitted: <strong>{counts.submitted}</strong>
          </span>
          <span className="px-3 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-medium">
            Assigned: <strong>{counts.assigned}</strong>
          </span>
          <span className="px-3 py-1 rounded-md bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 font-medium">
            Under Maint: <strong>{counts.in_progress}</strong>
          </span>
          {counts.need_more_time > 0 && (
            <span className="px-3 py-1 rounded-md bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 font-medium">
              Need Time: <strong>{counts.need_more_time}</strong>
            </span>
          )}
          {counts.pending_verification > 0 && (
            <span className="px-3 py-1 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-medium">
              Awaiting Verification: <strong>{counts.pending_verification}</strong>
            </span>
          )}
          <span className="px-3 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium">
            Verified: <strong>{counts.verified}</strong>
          </span>
          {counts.escalated > 0 && (
            <span className="px-3 py-1 rounded-md bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-medium">
              Escalated: <strong>{counts.escalated}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search ID, reporter, location..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted (Awaiting Review)</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">Under Maintenance</option>
              <option value="need_more_time">Additional Time Requested</option>
              <option value="pending_verification">Awaiting Verification</option>
              <option value="verified">Resolved &amp; Verified</option>
              <option value="escalated">Escalated</option>
              <option value="spam">Spam / Invalid</option>
            </select>
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Categories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Building Filter */}
          <div>
            <select
              value={buildingFilter}
              onChange={e => setBuildingFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Buildings</option>
              {buildings.map(bldg => (
                <option key={bldg} value={bldg}>{bldg}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filters & Reset */}
        {(statusFilter !== 'all' || categoryFilter !== 'all' || buildingFilter !== 'all' || searchQuery.trim()) && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="text-slate-500">
              Showing {filteredComplaints.length} of {allComplaints.length} complaints
            </span>
            <button
              onClick={() => {
                setStatusFilter('all');
                setCategoryFilter('all');
                setBuildingFilter('all');
                setSearchQuery('');
              }}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Complaints Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredComplaints.map(c => {
          const slaDays = c.sla_predicted_days ?? c.predicted_days ?? (c.sla_hours ? Math.round((c.sla_hours / 24) * 10) / 10 : null);
          const statusInfo = getStatusDisplay(c.status, 'admin');
          const tech = getAssignedTechnician(c);

          return (
            <div key={c.id} className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm bg-white dark:bg-slate-900 flex flex-col justify-between hover:shadow-md transition-shadow">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">#{c.id.substring(0,8)}</span>
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase
                    ${c.ai_severity === 'CRITICAL' ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400' : 
                      c.ai_severity === 'HIGH' ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400' : 
                      c.ai_severity === 'MEDIUM' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                    {c.ai_severity || 'LOW'}
                  </span>
                </div>

                <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-1.5">{c.category || 'General Maintenance'}</h3>
                
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 line-clamp-2">
                  {c.description || 'No description provided'}
                </p>

                <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400 mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Reporter:</span>
                    <span>{c.user_name || 'Anonymous'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Location:</span>
                    <span className="truncate">{c.location || c.building || 'Campus'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Reported:</span>
                    <span>{c.created_at ? new Date(c.created_at).toLocaleDateString() : 'Recent'}</span>
                  </div>
                  {tech.isAssigned ? (
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                      <HardHat className="h-3.5 w-3.5" />
                      <span className="font-semibold">Technician:</span>
                      <span className="truncate font-medium">{tech.name}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <HardHat className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-semibold">Technician:</span>
                      <span className="truncate italic">Waiting for Assignment</span>
                    </div>
                  )}
                  {slaDays && (
                    <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-400 font-semibold">
                      <span>Predicted SLA:</span>
                      <span>{slaDays} days</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize ${statusInfo.badgeClass}`}>
                    {statusInfo.label}
                  </span>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                    AI Conf: {c.detection_confidence || 0}%
                  </span>
                </div>
              </div>
              
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Link href={`/staff/complaints/${c.id}`} className="w-full block text-center bg-indigo-600 text-white rounded-lg py-2 text-sm font-semibold hover:bg-indigo-700 transition-colors">
                  View Full Details
                </Link>
              </div>
            </div>
          );
        })}
        {filteredComplaints.length === 0 && (
          <div className="col-span-full text-center py-12 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">No complaints match the selected filter criteria.</p>
          </div>
        )}
      </div>
    </div>
  );
}
