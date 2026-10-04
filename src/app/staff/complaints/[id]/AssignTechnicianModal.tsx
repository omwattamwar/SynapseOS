"use client";

import { useState, useEffect, useMemo } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { scoreTechnician } from "@/lib/assign-technician";
import { assignTechnicianAction } from "../actions";
import { 
  X, 
  Search, 
  UserCheck, 
  HardHat, 
  Briefcase, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Sparkles,
  ShieldCheck,
  ChevronRight
} from "lucide-react";

interface AssignTechnicianModalProps {
  complaint: any;
  isOpen: boolean;
  onClose: () => void;
  onAssigned?: (techName: string) => void;
}

export default function AssignTechnicianModal({
  complaint,
  isOpen,
  onClose,
  onAssigned
}: AssignTechnicianModalProps) {
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");

  // Confirmation state
  const [selectedTech, setSelectedTech] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSelectedTech(null);
      setErrorMsg(null);
      return;
    }

    async function fetchTechnicians() {
      setLoading(true);
      setErrorMsg(null);
      try {
        // 1. Fetch real maintenance staff from profiles collection
        const profilesSnap = await getDocs(collection(db, "profiles"));
        const rawStaff: any[] = [];
        profilesSnap.forEach((docSnap) => {
          const p = docSnap.data();
          const isMaintenance = 
            (p.staffRole && p.staffRole.toLowerCase() === "maintenance") || 
            (p.role && p.role.toLowerCase() === "maintenance") ||
            (p.department && ["general maintenance", "electrical", "plumbing", "carpentry", "maintenance"].includes(p.department.toLowerCase()));

          if (isMaintenance && !p.disabled) {
            rawStaff.push({
              id: docSnap.id,
              uid: docSnap.id,
              full_name: p.full_name || p.name || "Technician",
              email: p.email || "",
              department: p.department || "General Maintenance",
              availability_status: p.availability_status || "available",
              performance_score: p.performance_score !== undefined ? p.performance_score : 85,
              phone: p.phone || ""
            });
          }
        });

        // 2. Fetch active complaints to compute real-time workload per technician
        const activeComplaintsSnap = await getDocs(
          query(
            collection(db, "complaints"),
            where("status", "in", ["assigned", "in_progress", "need_more_time"])
          )
        );

        const workloadMap: Record<string, number> = {};
        activeComplaintsSnap.forEach((cDoc) => {
          const c = cDoc.data();
          const assignedId = c.assigned_to || c.assignedToUid;
          if (assignedId) {
            workloadMap[assignedId] = (workloadMap[assignedId] || 0) + 1;
          }
        });

        // 3. Compute score and reasons using existing recommendation algorithm
        const scored = rawStaff.map((tech) => {
          const currentWorkload = workloadMap[tech.id] || 0;
          const score = scoreTechnician({ ...tech, currentWorkload }, complaint);

          const reasons: string[] = [];
          if (score >= 40) reasons.push("Strong department match");
          else if (score >= 20) reasons.push("General skills suitable for task");

          if (currentWorkload === 0) reasons.push("0 active jobs");
          else if (currentWorkload <= 2) reasons.push(`Low workload (${currentWorkload} jobs)`);
          else reasons.push(`Active workload (${currentWorkload} jobs)`);

          if (tech.availability_status === "available") reasons.push("Available");
          else reasons.push("Marked as busy");

          return {
            ...tech,
            currentWorkload,
            matchScore: Math.round(score),
            reasons
          };
        });

        // Sort by match score descending
        scored.sort((a, b) => b.matchScore - a.matchScore);
        setTechnicians(scored);
      } catch (err: any) {
        console.error("Failed to load technicians:", err);
        setErrorMsg("Failed to load maintenance staff. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchTechnicians();
  }, [isOpen, complaint]);

  // Extract unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    technicians.forEach((t) => {
      if (t.department) set.add(t.department);
    });
    return Array.from(set).sort();
  }, [technicians]);

  // Filtered list
  const filteredTechs = useMemo(() => {
    return technicians.filter((t) => {
      if (deptFilter !== "all" && t.department !== deptFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = t.full_name?.toLowerCase().includes(q);
        const matchEmail = t.email?.toLowerCase().includes(q);
        const matchDept = t.department?.toLowerCase().includes(q);
        const matchId = t.id?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchDept && !matchId) return false;
      }
      return true;
    });
  }, [technicians, deptFilter, search]);

  const handleConfirmAssignment = async () => {
    if (!selectedTech || !complaint?.id) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await assignTechnicianAction({
        complaintId: complaint.id,
        technicianId: selectedTech.id
      });

      if (!res.success) {
        setErrorMsg(res.error || "Failed to assign technician.");
        setSubmitting(false);
        return;
      }

      if (onAssigned) {
        onAssigned(selectedTech.full_name);
      }
      onClose();
    } catch (err: any) {
      console.error("Assignment submission error:", err);
      setErrorMsg(err?.message || "An unexpected error occurred during assignment.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div 
        className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
              <HardHat className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Assign Maintenance Technician
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complaint #{complaint?.id?.substring(0, 8)} • {complaint?.category || "General Maintenance"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Error notification */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 flex items-center gap-3 text-sm text-red-700 dark:text-red-400">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Content area: Confirmation View vs List View */}
        {selectedTech ? (
          /* =================== CONFIRMATION STEP =================== */
          <div className="p-6 space-y-6 overflow-y-auto">
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-xl p-5">
              <h3 className="text-base font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-600" />
                Confirm Technician Assignment
              </h3>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                Please review the assignment details before confirming. The complaint status will transition to ASSIGNED and the job will immediately appear in the technician&apos;s priority queue.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    Complaint
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {complaint?.category || "Infrastructure Defect"}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    #{complaint?.id}
                  </p>
                </div>

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    Location
                  </span>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {complaint?.location || complaint?.building || "Campus Area"}
                  </p>
                  {complaint?.room && (
                    <p className="text-xs text-slate-500 mt-0.5">{complaint.room}</p>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    Technician
                  </span>
                  <p className="font-bold text-indigo-600 dark:text-indigo-400 text-base">
                    {selectedTech.full_name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedTech.email}</p>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">UID: {selectedTech.id}</p>
                </div>

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    Department & Workload
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {selectedTech.department}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {selectedTech.availability_status}
                    </span>
                    <span className="text-xs text-slate-500">
                      {selectedTech.currentWorkload} active {selectedTech.currentWorkload === 1 ? "job" : "jobs"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedTech(null)}
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                Back to List
              </button>
              <button
                type="button"
                onClick={handleConfirmAssignment}
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-colors flex items-center gap-2 shadow-lg shadow-indigo-600/20 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Assigning...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirm Assignment</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* =================== LIST VIEW =================== */
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Search and Filters */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff by name, email, or UID..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {/* Technicians List */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {loading ? (
                <div className="py-16 text-center text-slate-500 space-y-3">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-indigo-600" />
                  <p className="text-sm">Loading registered maintenance staff...</p>
                </div>
              ) : filteredTechs.length === 0 ? (
                <div className="py-16 text-center text-slate-500 dark:text-slate-400 space-y-2">
                  <Briefcase className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {technicians.length === 0 
                      ? "No maintenance staff registered yet." 
                      : "No currently available maintenance staff."}
                  </h4>
                  <p className="text-xs">
                    {technicians.length === 0
                      ? "Registered maintenance employees will appear dynamically here."
                      : "Try adjusting your search query or department filter."}
                  </p>
                </div>
              ) : (
                filteredTechs.map((tech) => (
                  <div
                    key={tech.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-indigo-300 dark:hover:border-indigo-700/60 hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-base text-slate-900 dark:text-white">
                          {tech.full_name}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400">
                          {tech.department}
                        </span>
                        {tech.matchScore >= 40 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                            <Sparkles className="h-3 w-3" />
                            Recommended
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                        <span>{tech.email}</span>
                        <span className="font-mono text-slate-400">ID: {tech.id.substring(0, 10)}...</span>
                      </div>

                      <div className="flex items-center gap-3 pt-1 text-xs text-slate-600 dark:text-slate-400 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <span 
                            className={`h-2 w-2 rounded-full ${
                              tech.availability_status === "available" 
                                ? "bg-emerald-500" 
                                : "bg-amber-500"
                            }`} 
                          />
                          <span className="capitalize">{tech.availability_status}</span>
                        </span>

                        <span className="text-slate-400">•</span>
                        <span>
                          <strong>{tech.currentWorkload}</strong> active {tech.currentWorkload === 1 ? "job" : "jobs"}
                        </span>

                        {tech.reasons?.length > 0 && (
                          <>
                            <span className="text-slate-400">•</span>
                            <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                              {tech.reasons[0]}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedTech(tech)}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-600 dark:hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <span>Select</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs text-slate-500">
              <span>
                Registered staff: {technicians.length}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
