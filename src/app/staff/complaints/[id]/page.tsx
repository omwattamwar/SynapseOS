"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import Link from "next/link";
import { 
  ArrowLeft, 
  UserCheck, 
  HardHat, 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  Ban,
  Loader2,
  Calendar,
  Building,
  Mail,
  User,
  Brain,
  History,
  FileText
} from "lucide-react";
import AssignTechnicianModal from "./AssignTechnicianModal";
import EscalateModal from "./EscalateModal";
import MarkSpamModal from "./MarkSpamModal";
import { verifyRepairAction } from "../actions";
import { 
  getComplaintBeforeImageUrl, 
  getComplaintAfterImageUrl, 
  getAssignedTechnician, 
  getStatusDisplay 
} from "@/lib/complaint-utils";

export default function ComplaintDetailAdmin({ params }: { params: { id: string } }) {
  const [complaint, setComplaint] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [isMarkSpamModalOpen, setIsMarkSpamModalOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [afterPhotoFailed, setAfterPhotoFailed] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    // Real-time Firestore onSnapshot listener
    const docRef = doc(db, "complaints", params.id);
    const unsubscribe = onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        setComplaint({ id: snap.id, ...snap.data() });
        setAfterPhotoFailed(false);
      } else {
        setComplaint(null);
      }
      setLoading(false);
    }, (error) => {
      console.error("Complaint snapshot error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [params.id]);

  const handleVerifyRepair = async () => {
    if (!complaint?.id) return;
    setVerifying(true);
    setToast(null);
    try {
      const res = await verifyRepairAction(complaint.id);
      if (res.success) {
        setToast({ message: "Repair verified successfully. Complaint status updated to RESOLVED & VERIFIED.", type: "success" });
      } else {
        setToast({ message: res.error || "Failed to verify repair.", type: "error" });
      }
    } catch (err: any) {
      console.error("Verify repair error:", err);
      setToast({ message: err?.message || "Error verifying repair.", type: "error" });
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-indigo-600 mb-2" />
        <p className="text-sm">Loading complaint details...</p>
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4">
        <Link href="/staff/complaints" className="inline-flex items-center text-sm font-semibold text-indigo-600 hover:text-indigo-500">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Live Complaints
        </Link>
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <AlertCircle className="h-10 w-10 text-slate-400 mx-auto mb-2" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Complaint Not Found</h2>
          <p className="text-xs text-slate-500 mt-1">This complaint may have been deleted or does not exist.</p>
        </div>
      </div>
    );
  }

  const c = complaint;
  const statusInfo = getStatusDisplay(c.status, 'admin');
  const tech = getAssignedTechnician(c);
  const beforePhoto = getComplaintBeforeImageUrl(c);
  const afterPhoto = getComplaintAfterImageUrl(c);

  const effectiveSlaDays = c.sla_predicted_days ?? c.predicted_days ?? (c.sla_hours ? Math.round((c.sla_hours / 24) * 10) / 10 : (c.sla_deadline && c.created_at ? Math.max(1, Math.round((new Date(c.sla_deadline).getTime() - new Date(c.created_at).getTime()) / (1000 * 60 * 60 * 24) * 10) / 10) : null));
  const hasImage = !!beforePhoto;
  const detectedObjectDisplay = (!c.ai_detected_object || c.ai_detected_object.toLowerCase() === 'unknown') 
    ? (hasImage ? "No defect object detected" : "Visual analysis unavailable (text report)")
    : c.ai_detected_object;

  const isAssigned = tech.isAssigned;
  const isPendingVerification = c.status === "resolved_pending_verification" || c.status === "resolved";
  const isVerified = c.status === "verified";
  const isSpam = c.status === "spam";
  const isEscalated = c.status === "escalated";
  const isNeedMoreTime = c.status === "need_more_time";
  const isSubmitted = c.status === "submitted" || c.status === "open";

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
      {/* Top Navigation */}
      <div>
        <Link 
          href="/staff/complaints" 
          className="inline-flex items-center text-sm font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Live Complaints
        </Link>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-sm ${
          toast.type === "success" 
            ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50" 
            : "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50"
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-xs font-bold underline ml-4">Dismiss</button>
        </div>
      )}

      {/* Status Warning / Escalation / Need More Time / Awaiting Verification / Spam Banners */}
      {isSubmitted && (
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-800 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-blue-900 dark:text-blue-200">
              New Complaint Awaiting Administrative Review
            </h4>
            <p className="text-blue-800 dark:text-blue-300 mt-1">
              This complaint has been submitted and is waiting for your review. Please evaluate AI diagnostics and assign a maintenance technician.
            </p>
          </div>
        </div>
      )}

      {isNeedMoreTime && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3">
          <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-amber-900 dark:text-amber-200">
              Technician Requested Additional Time
            </h4>
            <p className="text-amber-800 dark:text-amber-300 mt-1">
              {c.need_more_time_reason || c.moreTimeReason || "Technician requested extra time for parts procurement or complex repair."}
            </p>
            {(c.need_more_time_at || c.moreTimeAt) && (
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                Requested at: {new Date(c.need_more_time_at || c.moreTimeAt).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {isPendingVerification && !isVerified && (
        <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-800 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-purple-900 dark:text-purple-200">
              Repair Completed — Awaiting Administrator Verification
            </h4>
            <p className="text-purple-800 dark:text-purple-300 mt-1">
              The assigned technician has marked this repair complete and submitted photographic evidence below. Please review Before & After photos and click &quot;Verify Repair&quot; to officially close the ticket.
            </p>
          </div>
        </div>
      )}

      {isVerified && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-emerald-900 dark:text-emerald-200">
              RESOLVED &amp; VERIFIED
            </h4>
            <p className="text-emerald-800 dark:text-emerald-300 mt-1">
              This repair has been inspected and officially verified by campus administration.
            </p>
            {c.verified_at && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                Verified at: {new Date(c.verified_at).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {isEscalated && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-red-900 dark:text-red-200">
              Complaint Escalated to High Priority
            </h4>
            <p className="text-red-800 dark:text-red-300 mt-1">
              {c.escalation_reason || c.escalated_reason || "Escalated for immediate administrative intervention."}
            </p>
            {c.escalated_at && (
              <p className="text-xs text-red-700 dark:text-red-400 mt-1">
                Escalated on: {new Date(c.escalated_at).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {isSpam && (
        <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 flex items-start gap-3">
          <Ban className="h-5 w-5 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-slate-900 dark:text-white">
              Flagged as Spam / Invalid Complaint
            </h4>
            <p className="text-slate-700 dark:text-slate-300 mt-1">
              {c.spam_reason || "Classified as non-actionable or invalid by administrator."}
            </p>
            {c.spam_marked_at && (
              <p className="text-xs text-slate-500 mt-1">
                Marked on: {new Date(c.spam_marked_at).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Section 1: Complaint Header Card */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <span className="text-xs font-mono text-slate-400">#{c.id}</span>
              <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs uppercase tracking-wider ${statusInfo.badgeClass}`}>
                {statusInfo.label}
              </span>

              {c.ai_severity && (
                <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs uppercase ${
                  c.ai_severity === "CRITICAL" ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400" :
                  c.ai_severity === "HIGH" ? "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400" :
                  c.ai_severity === "MEDIUM" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400" :
                  "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}>
                  Severity: {c.ai_severity}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {c.category || "General Maintenance Defect"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Reported: {c.created_at ? new Date(c.created_at).toLocaleString() : "Not available"}
            </p>
          </div>

          <div className="flex sm:flex-col items-start sm:items-end gap-2 text-right">
            {effectiveSlaDays ? (
              <div className="bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900/40 rounded-xl px-4 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block">AI-Predicted SLA</span>
                <span className="text-lg font-black text-purple-700 dark:text-purple-300">{effectiveSlaDays} days</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Assigned Technician Banner */}
        {isAssigned ? (
          <div className="mt-5 p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0">
                <HardHat className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase text-amber-800 dark:text-amber-400">Assigned Technician:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{tech.name}</span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 flex items-center gap-3 flex-wrap">
                  <span>{tech.department}</span>
                  {tech.email && <span>• {tech.email}</span>}
                  {tech.assignedAt && (
                    <span>• Assigned on {new Date(tech.assignedAt).toLocaleDateString()}</span>
                  )}
                </div>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${statusInfo.badgeClass} self-start sm:self-center`}>
              Status: {statusInfo.label}
            </span>
          </div>
        ) : (
          <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 shrink-0">
                <HardHat className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">Assigned Technician:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Waiting for Admin Assignment</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">No maintenance staff assigned yet. Click &quot;Assign Technician&quot; below to dispatch work.</p>
              </div>
            </div>
            <button
              onClick={() => setIsAssignModalOpen(true)}
              className="px-3.5 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors self-start sm:self-center shrink-0"
            >
              Assign Now
            </button>
          </div>
        )}
      </section>

      {/* Section 2: Reporter & Location */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          Reporter & Location Information
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">Reporter Name</span>
            <span className="font-medium text-slate-900 dark:text-white">{c.user_name || "Anonymous / Campus User"}</span>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">Reporter Email</span>
            <span className="font-medium text-slate-900 dark:text-white">{c.user_email || "Not provided"}</span>
          </div>
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">Location</span>
            <span className="font-medium text-slate-900 dark:text-white">{c.location || c.building || "Campus"}</span>
          </div>
        </div>

        {c.description && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1">Issue Description</span>
            <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              {c.description}
            </p>
          </div>
        )}
      </section>

      {/* Section 3: Photographic Evidence (Before & After) */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          Visual Evidence (Before & After)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="font-semibold mb-2 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              BEFORE REPAIR (Reported Defect)
            </h3>
            {beforePhoto ? (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                <img 
                  src={beforePhoto} 
                  alt="Before repair defect" 
                  className="w-full h-64 object-cover" 
                />
              </div>
            ) : (
              <div className="w-full h-64 bg-slate-50 dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400">
                No before photo available
              </div>
            )}
          </div>

          <div>
            <h3 className="font-semibold mb-2 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>AFTER REPAIR (Technician Evidence)</span>
              {afterPhoto && !afterPhotoFailed && (
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                  Evidence Submitted
                </span>
              )}
              {afterPhoto && afterPhotoFailed && (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-full">
                  Evidence Load Failed
                </span>
              )}
            </h3>
            {afterPhoto ? (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 relative min-h-[16rem]">
                {!afterPhotoFailed ? (
                  <img 
                    src={afterPhoto} 
                    alt="After repair verification" 
                    className="w-full h-64 object-cover" 
                    onError={() => setAfterPhotoFailed(true)}
                  />
                ) : (
                  <div className="w-full h-64 bg-red-50/90 dark:bg-red-950/40 p-4 flex flex-col items-center justify-center text-center">
                    <AlertTriangle className="h-8 w-8 text-red-500 mb-2" />
                    <span className="text-sm font-bold text-red-800 dark:text-red-400">Repair evidence could not be loaded.</span>
                    <span className="text-xs text-red-600 dark:text-red-300 mt-1 max-w-xs">
                      The image file could not be retrieved from the storage server or URL is unreachable.
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full h-64 bg-slate-50 dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-xs text-slate-400 p-4 text-center">
                <span className="font-medium text-slate-500">After repair photo not available</span>
                <span className="mt-1 text-[11px] text-slate-400">The assigned technician will upload repair evidence upon work completion.</span>
              </div>
            )}
          </div>
        </div>

        {/* Repair Notes & Resolution Details if present */}
        {c.resolution_notes && (
          <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
              Technician Repair Notes
            </span>
            <p className="text-sm text-slate-800 dark:text-slate-200">{c.resolution_notes}</p>
          </div>
        )}
      </section>

      {/* Section 4: Explainable AI Panel */}
      <section className="bg-indigo-50/60 dark:bg-slate-900/60 p-6 rounded-2xl shadow-sm border border-indigo-100 dark:border-slate-800">
        <h2 className="text-base font-bold text-indigo-950 dark:text-indigo-300 mb-4 border-b border-indigo-100 dark:border-slate-800 pb-2 flex items-center gap-2">
          <Brain className="h-5 w-5 text-indigo-600" />
          Explainable AI Analysis
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs mb-4">
          <div>
            <span className="font-semibold text-slate-500 block mb-0.5">Detected Object:</span>
            <span className="font-bold text-slate-900 dark:text-white">{detectedObjectDisplay}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-500 block mb-0.5">Material:</span>
            <span className="font-bold text-slate-900 dark:text-white">{c.ai_material || "Standard"}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-500 block mb-0.5">Severity:</span>
            <span className="font-bold text-slate-900 dark:text-white">{c.ai_severity || "LOW"}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-500 block mb-0.5">AI Confidence:</span>
            <span className="font-bold text-slate-900 dark:text-white">{c.detection_confidence || 0}%</span>
          </div>
        </div>

        {c.ai_reasoning && (
          <div className="mb-3">
            <span className="font-semibold text-xs text-slate-500 block mb-1">AI Reasoning:</span>
            <p className="bg-white dark:bg-slate-950 p-3.5 rounded-xl border border-indigo-100 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-300">
              {c.ai_reasoning}
            </p>
          </div>
        )}

        {c.ai_recommended_action && (
          <div>
            <span className="font-semibold text-xs text-slate-500 block mb-1">Recommended Action:</span>
            <p className="bg-white dark:bg-slate-950 p-3.5 rounded-xl border border-indigo-100 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-300 font-medium">
              {c.ai_recommended_action}
            </p>
          </div>
        )}
      </section>

      {/* Section 5: Timeline */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
          Lifecycle Timeline
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs font-semibold text-center">
          <div className={`p-3 rounded-xl border ${c.created_at ? "bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>1. Submitted</span>
            <span className="block text-[11px] font-normal mt-0.5">{c.created_at ? new Date(c.created_at).toLocaleDateString() : "-"}</span>
          </div>

          <div className={`p-3 rounded-xl border ${c.ai_analysis || c.detection_confidence ? "bg-indigo-50 border-indigo-200 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>2. AI Analyzed</span>
            <span className="block text-[11px] font-normal mt-0.5">{c.created_at ? new Date(c.created_at).toLocaleDateString() : "-"}</span>
          </div>

          <div className={`p-3 rounded-xl border ${isAssigned ? "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>3. Assigned</span>
            <span className="block text-[11px] font-normal mt-0.5">
              {tech.assignedAt ? new Date(tech.assignedAt).toLocaleDateString() : (isAssigned ? tech.name : "Pending")}
            </span>
          </div>

          <div className={`p-3 rounded-xl border ${c.status === "in_progress" || isNeedMoreTime || isPendingVerification || isVerified ? "bg-cyan-50 border-cyan-200 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>4. Under Maint.</span>
            <span className="block text-[11px] font-normal mt-0.5">
              {c.started_at || c.startedAt ? new Date(c.started_at || c.startedAt).toLocaleDateString() : (c.status === "in_progress" ? "Active" : "-")}
            </span>
          </div>

          <div className={`p-3 rounded-xl border ${isPendingVerification || isVerified ? "bg-purple-50 border-purple-200 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>5. Repaired</span>
            <span className="block text-[11px] font-normal mt-0.5">
              {c.resolved_at ? new Date(c.resolved_at).toLocaleDateString() : "-"}
            </span>
          </div>

          <div className={`p-3 rounded-xl border ${isVerified ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50" : "bg-slate-50 text-slate-400"}`}>
            <span>6. Verified</span>
            <span className="block text-[11px] font-normal mt-0.5">
              {c.verified_at ? new Date(c.verified_at).toLocaleDateString() : "-"}
            </span>
          </div>
        </div>
      </section>

      {/* Section 6: Action Buttons & Verification */}
      <section className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Assign / Reassign Button */}
          {!isSpam && !isVerified && (
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(true)}
              className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 shadow-md shadow-indigo-600/20 transition-all flex items-center gap-2"
            >
              <UserCheck className="h-4 w-4" />
              <span>{isAssigned ? "Reassign Technician" : "Assign Technician"}</span>
            </button>
          )}

          {/* Escalate Action Button */}
          {!isSpam && !isVerified && !isPendingVerification && (
            <button
              type="button"
              onClick={() => setIsEscalateModalOpen(true)}
              className="px-4 py-2.5 bg-amber-500 text-white rounded-xl font-bold text-sm hover:bg-amber-600 shadow-md shadow-amber-500/20 transition-all flex items-center gap-2"
            >
              <AlertTriangle className="h-4 w-4" />
              <span>Escalate</span>
            </button>
          )}

          {/* Mark as Spam Action Button */}
          {!isSpam && !isVerified && !isPendingVerification && (
            <button
              type="button"
              onClick={() => setIsMarkSpamModalOpen(true)}
              className="px-4 py-2.5 bg-slate-700 text-white rounded-xl font-bold text-sm hover:bg-slate-800 shadow-md shadow-slate-700/20 transition-all flex items-center gap-2"
            >
              <Ban className="h-4 w-4" />
              <span>Mark as Spam</span>
            </button>
          )}

          {/* Admin Verification Action if repair completed */}
          {isPendingVerification && !isVerified && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
              <button
                type="button"
                onClick={handleVerifyRepair}
                disabled={verifying || !afterPhoto || afterPhotoFailed}
                className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all flex items-center gap-2 disabled:opacity-50 disabled:bg-slate-400 disabled:cursor-not-allowed"
                title={!afterPhoto ? "Cannot verify: After repair photo is missing" : afterPhotoFailed ? "Cannot verify: Repair evidence image failed to load" : "Verify repair and close ticket"}
              >
                {verifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verify Repair</span>
                  </>
                )}
              </button>
              {(!afterPhoto || afterPhotoFailed) && (
                <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                  ⚠️ Verifiable After Repair Photo required to confirm repair
                </span>
              )}
            </div>
          )}

          {isVerified && (
            <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-bold text-xs">
              <CheckCircle2 className="h-4 w-4" />
              <span>RESOLVED &amp; VERIFIED</span>
            </div>
          )}
        </div>

        <div className="text-xs text-slate-500">
          Last updated: {c.updated_at ? new Date(c.updated_at).toLocaleTimeString() : "Just now"}
        </div>
      </section>

      {/* Assign Technician Modal */}
      <AssignTechnicianModal
        complaint={c}
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        onAssigned={(techName) => {
          setToast({ message: `Successfully assigned complaint to ${techName}.`, type: "success" });
        }}
      />

      {/* Escalate Modal */}
      <EscalateModal
        complaintId={c.id}
        isOpen={isEscalateModalOpen}
        onClose={() => setIsEscalateModalOpen(false)}
        onEscalated={() => {
          setToast({ message: "Complaint has been escalated to High Priority.", type: "success" });
        }}
      />

      {/* Mark as Spam Modal */}
      <MarkSpamModal
        complaintId={c.id}
        isOpen={isMarkSpamModalOpen}
        onClose={() => setIsMarkSpamModalOpen(false)}
        onMarked={() => {
          setToast({ message: "Complaint marked as Spam / Invalid.", type: "success" });
        }}
      />
    </div>
  );
}
