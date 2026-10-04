"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { doc, onSnapshot, getDoc, updateDoc } from "firebase/firestore";
import { 
  ArrowLeft, 
  Clock, 
  CheckCircle, 
  CheckCircle2,
  BrainCircuit, 
  AlertTriangle, 
  User, 
  MapPin, 
  XCircle, 
  Info, 
  Image as ImageIcon,
  HardHat,
  Ban,
  Share2,
  ShieldCheck
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import ReadAloudButton from "@/components/ReadAloudButton";
import { 
  getComplaintBeforeImageUrl, 
  getComplaintAfterImageUrl, 
  getAssignedTechnician, 
  getStatusDisplay 
} from "@/lib/complaint-utils";

export default function ComplaintDetail({ params }: { params: { id: string } }) {
  const [c, setC] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [reporter, setReporter] = useState<any>(null);
  const [timeLeft, setTimeLeft] = useState<string>("—");
  const [updating, setUpdating] = useState(false);
  const [afterPhotoFailed, setAfterPhotoFailed] = useState(false);

  useEffect(() => {
    // Real-time onSnapshot listener for instant updates without page refresh
    const docRef = doc(db, 'complaints', params.id);
    const unsubscribe = onSnapshot(docRef, async (snap) => {
      if (snap.exists()) {
        const data = { id: snap.id, ...snap.data() } as any;
        setC(data);
        setAfterPhotoFailed(false);

        // Fetch location names if needed
        const locMap: Record<string, string> = {};
        if (data.building_id) {
          try {
            const bSnap = await getDoc(doc(db, 'buildings', data.building_id));
            if (bSnap.exists()) locMap[data.building_id] = bSnap.data().name;
          } catch (e) {}
        }
        if (data.floor_id) {
          try {
            const fSnap = await getDoc(doc(db, 'floors', data.floor_id));
            if (fSnap.exists()) locMap[data.floor_id] = fSnap.data().name;
          } catch (e) {}
        }
        if (data.room_id) {
          try {
            const rSnap = await getDoc(doc(db, 'rooms', data.room_id));
            if (rSnap.exists()) locMap[data.room_id] = rSnap.data().name;
          } catch (e) {}
        }
        setLocations(locMap);

        // Fetch Reporter profile
        if (data.user_id) {
          try {
            const pSnap = await getDoc(doc(db, 'profiles', data.user_id));
            if (pSnap.exists()) setReporter(pSnap.data());
          } catch (e) {}
        }
      } else {
        setC(null);
      }
      setLoading(false);
    }, (error) => {
      console.error("Complaint snapshot error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [params.id]);

  // Countdown timer for SLA
  useEffect(() => {
    if (!c || !c.sla_deadline || c.status === 'resolved' || c.status === 'resolved_pending_verification' || c.status === 'verified') return;

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const deadline = new Date(c.sla_deadline).getTime();
      const diff = deadline - now;

      if (diff <= 0) {
        setTimeLeft("OVERDUE");
        clearInterval(interval);
      } else {
        const h = Math.floor(diff / (1000 * 60 * 60));
        const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeft(`${h}h ${m}m remaining`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [c]);

  const handleWithdraw = async () => {
    if (!confirm("Are you sure you want to withdraw this complaint?")) return;
    setUpdating(true);
    try {
      await updateDoc(doc(db, 'complaints', c.id), { 
        status: 'withdrawn', 
        updated_at: new Date().toISOString() 
      });
      setC((prev: any) => ({ ...prev, status: 'withdrawn' }));
    } catch (e) {
      console.error("Withdraw error:", e);
    }
    setUpdating(false);
  };

  if (loading) {
    return <div className="py-12 text-center text-slate-500">Loading complaint details...</div>;
  }

  if (!c) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Link href="/dashboard/complaints" className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-500">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to My Complaints
        </Link>
        <div className="text-center bg-white dark:bg-slate-800 p-12 rounded-lg border border-slate-200 dark:border-slate-700">
          <Info className="mx-auto h-12 w-12 text-slate-400 mb-4" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Complaint Not Found</h2>
          <p className="text-xs text-slate-500 mt-1">This report may have been deleted or does not exist.</p>
        </div>
      </div>
    );
  }

  const statusInfo = getStatusDisplay(c.status, 'student');
  const tech = getAssignedTechnician(c);
  const beforePhoto = getComplaintBeforeImageUrl(c);
  const afterPhoto = getComplaintAfterImageUrl(c);

  const locName = [locations[c.building_id], locations[c.floor_id], locations[c.room_id]].filter(Boolean).join(" > ") || c.location || c.building || "Campus Facility";
  const reportedDate = c.created_at ? new Date(c.created_at).toLocaleDateString() : 'Unknown Date';

  const isSubmitted = c.status === 'submitted' || c.status === 'open';
  const isAssigned = tech.isAssigned;
  const isNeedMoreTime = c.status === 'need_more_time';
  const isPendingVerification = c.status === 'resolved_pending_verification' || c.status === 'resolved';
  const isVerified = c.status === 'verified';
  const isEscalated = c.status === 'escalated';
  const isSpam = c.status === 'spam';

  // Timeline steps
  const steps = [
    { label: "1. Submitted", date: c.created_at, active: true },
    { label: "2. AI Analyzed", date: c.created_at, active: !!(c.ai_reasoning || c.detection_confidence) },
    { 
      label: "3. Assigned", 
      date: tech.assignedAt || (isAssigned ? c.updated_at : null), 
      active: isAssigned,
      subtitle: isAssigned ? tech.name : "Waiting for Admin"
    },
    { 
      label: "4. Under Maint.", 
      date: c.started_at || c.startedAt || (c.status === 'in_progress' ? c.updated_at : null), 
      active: c.status === 'in_progress' || isNeedMoreTime || isPendingVerification || isVerified 
    },
    { 
      label: "5. Repaired", 
      date: c.resolved_at || c.resolvedAt, 
      active: isPendingVerification || isVerified,
      subtitle: isPendingVerification && !isVerified ? "Awaiting Verification" : undefined
    },
    { 
      label: "6. Verified", 
      date: c.verified_at || (isVerified ? c.updated_at : null), 
      active: isVerified,
      subtitle: isVerified ? "Resolved & Verified" : undefined
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <Link href="/dashboard/complaints" className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 mb-2">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to My Complaints
      </Link>

      <PageHeader 
        title={`Complaint #${c.id.substring(0,8)}`}
        subtitle={`Reported on ${reportedDate} • Status: ${statusInfo.label}`}
        action={
          <div className="flex items-center gap-3">
            <button 
              onClick={() => {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(window.location.href);
                  alert("Link copied to clipboard!");
                }
              }}
              className="flex items-center rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Share2 className="mr-2 h-4 w-4 text-slate-500" /> Share
            </button>
            {isSubmitted && (
              <button
                onClick={handleWithdraw}
                disabled={updating}
                className="flex items-center rounded-lg bg-red-50 dark:bg-red-900/20 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors disabled:opacity-50"
              >
                <XCircle className="mr-2 h-4 w-4" /> Withdraw Complaint
              </button>
            )}
          </div>
        }
      />

      {/* Special Lifecycle Status Banners */}
      {isSubmitted && (
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-800 flex items-start gap-3">
          <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-blue-900 dark:text-blue-200">
              Complaint Submitted
            </h4>
            <p className="text-blue-800 dark:text-blue-300 mt-1">
              Your complaint has been submitted and is waiting for administrative review.
            </p>
          </div>
        </div>
      )}

      {isNeedMoreTime && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3">
          <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-amber-900 dark:text-amber-200">
              Maintenance Requires Additional Time
            </h4>
            <p className="text-amber-800 dark:text-amber-300 mt-1">
              The maintenance team needs additional time to complete the repair.
            </p>
            {(c.need_more_time_reason || c.moreTimeReason) && (
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-1 font-medium bg-amber-100/70 dark:bg-amber-900/40 p-2 rounded-lg">
                Reason: {c.need_more_time_reason || c.moreTimeReason}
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
              Repair Completed — Awaiting Administrative Verification
            </h4>
            <p className="text-purple-800 dark:text-purple-300 mt-1">
              The technician has completed maintenance work. A campus administrator is reviewing the evidence for final verification.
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
              The maintenance repair work has been officially inspected and verified by campus administration.
            </p>
          </div>
        </div>
      )}

      {isEscalated && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-red-900 dark:text-red-200">
              Complaint Escalated
            </h4>
            <p className="text-red-800 dark:text-red-300 mt-1">
              {c.escalation_reason || c.escalated_reason || "This complaint has been prioritized for administrative escalation."}
            </p>
          </div>
        </div>
      )}

      {isSpam && (
        <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 flex items-start gap-3">
          <Ban className="h-5 w-5 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm">
            <h4 className="font-bold text-slate-900 dark:text-white">
              Complaint Closed as Non-Actionable / Spam
            </h4>
            <p className="text-slate-700 dark:text-slate-300 mt-1">
              {c.spam_reason || "This report was reviewed by administrators and flagged as non-actionable."}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Col (Description, Technician, Photos, Timeline) */}
        <div className="lg:col-span-2 space-y-6">
          
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-3">
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2 text-lg">
                  {c.category || "General Maintenance Defect"}
                </h3>
                <ReadAloudButton text={`Complaint category is ${c.category}. Description: ${c.description}. Status is ${statusInfo.label}.`} />
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${statusInfo.badgeClass}`}>
                {statusInfo.label}
              </span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{c.description || "No description provided."}</p>
          </div>

          {/* Assigned Technician Banner */}
          {isAssigned ? (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 p-5 rounded-xl border border-amber-200 dark:border-amber-900/40 flex items-center gap-4">
              <div className="p-3 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0">
                <HardHat className="h-6 w-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold uppercase text-amber-800 dark:text-amber-400">
                  Assigned Maintenance Technician
                </div>
                <div className="font-bold text-slate-900 dark:text-white text-base">
                  {tech.name}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap gap-2 mt-0.5">
                  <span>{tech.department}</span>
                  {tech.email && <span>• {tech.email}</span>}
                  {tech.assignedAt && (
                    <span>• Assigned on {new Date(tech.assignedAt).toLocaleDateString()}</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-4">
              <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-400 shrink-0">
                <HardHat className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  Assigned Technician
                </div>
                <div className="font-bold text-slate-700 dark:text-slate-300 text-base">
                  Waiting for Admin Assignment
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your complaint has been submitted and is awaiting administrative review. A maintenance technician will be assigned shortly.
                </p>
              </div>
            </div>
          )}

          {/* Location & Reporter */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center text-sm">
                <MapPin className="mr-2 h-4 w-4 text-slate-400" /> Location
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">{locName}</p>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center text-sm">
                <User className="mr-2 h-4 w-4 text-slate-400" /> Reporter
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">{c.user_name || reporter?.full_name || "Campus User"}</p>
            </div>
          </div>

          {/* Photos (Before & After) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-sm">
                BEFORE REPAIR (Reported Defect)
              </h3>
              {beforePhoto ? (
                <div className="relative w-full h-48 rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  <img 
                    src={beforePhoto} 
                    alt="Before repair defect" 
                    className="w-full h-48 object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                      e.currentTarget.nextElementSibling?.classList.add('flex');
                    }}
                  />
                  <div className="hidden absolute inset-0 bg-slate-50 dark:bg-slate-950 flex-col items-center justify-center text-slate-500 dark:text-slate-400">
                    <ImageIcon className="h-8 w-8 mb-2 opacity-50" />
                    <span className="text-xs font-medium">Image unavailable</span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-48 bg-slate-50 dark:bg-slate-950 rounded-md border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 text-xs">
                  <ImageIcon className="h-8 w-8 mb-1 opacity-50" />
                  <span>No before photo provided</span>
                </div>
              )}
            </div>
            
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-sm flex items-center justify-between">
                <span>AFTER REPAIR (Completed Work)</span>
                {afterPhoto && !afterPhotoFailed && (
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                    Evidence Uploaded
                  </span>
                )}
                {afterPhoto && afterPhotoFailed && (
                  <span className="text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-full">
                    Evidence Load Failed
                  </span>
                )}
              </h3>
              {afterPhoto ? (
                <div className="relative w-full h-48 rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  {!afterPhotoFailed ? (
                    <img 
                      src={afterPhoto} 
                      alt="After repair verification" 
                      className="w-full h-48 object-cover" 
                      onError={() => setAfterPhotoFailed(true)}
                    />
                  ) : (
                    <div className="w-full h-48 bg-red-50/90 dark:bg-red-950/40 p-4 flex flex-col items-center justify-center text-center">
                      <AlertTriangle className="h-6 w-6 text-red-500 mb-1" />
                      <span className="text-xs font-bold text-red-800 dark:text-red-400">Repair evidence could not be loaded.</span>
                      <span className="text-[11px] text-red-600/80 mt-0.5">The photo could not be fetched from the storage server.</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full h-48 bg-slate-50 dark:bg-slate-950 rounded-md border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-center p-4">
                  <span className="text-sm font-medium text-slate-400">After repair photo not available</span>
                  <span className="text-xs text-slate-400 mt-1">Evidence will be uploaded once maintenance repair is completed.</span>
                </div>
              )}
            </div>
          </div>

          {/* Technician Resolution Notes if resolved */}
          {c.resolution_notes && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Technician Repair Notes
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                {c.resolution_notes}
              </p>
            </div>
          )}

          {/* Status Timeline */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-6 text-sm">Status Timeline</h3>
            <div className="space-y-6">
              {steps.map((step, i) => (
                <div key={i} className="relative pl-6">
                  {i !== steps.length - 1 && (
                    <div className={`absolute left-2.5 top-3 w-0.5 h-full -ml-px ${step.active ? 'bg-blue-600 dark:bg-blue-900' : 'bg-slate-200 dark:bg-slate-800'}`} />
                  )}
                  <div className={`absolute left-1 top-1 w-3 h-3 rounded-full border-2 bg-white dark:bg-slate-900 ${step.active ? 'border-blue-600 dark:border-blue-500' : 'border-slate-300 dark:border-slate-600'}`} />
                  <div>
                    <p className={`text-sm font-medium ${step.active ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                      {step.label}
                      {step.subtitle && (
                        <span className="ml-2 text-xs font-normal text-indigo-600 dark:text-indigo-400">
                          ({step.subtitle})
                        </span>
                      )}
                    </p>
                    {step.active && step.date && (
                      <p className="text-xs text-slate-500">{new Date(step.date).toLocaleString()}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Col (AI Panel & SLA) */}
        <div className="space-y-6">
          
          {/* XAI Panel */}
          <div className="bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/30 dark:to-blue-950/30 p-6 rounded-xl border border-indigo-100 dark:border-indigo-900/50 shadow-sm">
            <h3 className="font-bold text-indigo-900 dark:text-indigo-100 mb-6 flex items-center">
              <BrainCircuit className="mr-2 h-5 w-5" /> AI Explainability
            </h3>
            {c.ai_reasoning || c.detection_confidence ? (
              <div className="space-y-5 text-sm">
                <div>
                  <span className="block text-indigo-700/70 dark:text-indigo-300/70 font-semibold mb-1">Detected Object</span>
                  <span className="text-indigo-950 dark:text-indigo-50 bg-white dark:bg-indigo-900/50 px-3 py-1.5 rounded-md border border-indigo-100 dark:border-indigo-800 inline-block font-medium">
                    {(!c.ai_detected_object || c.ai_detected_object.toLowerCase() === "unknown") 
                      ? (beforePhoto ? "No defect object detected" : "Visual analysis unavailable (text report)") 
                      : c.ai_detected_object}
                  </span>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-indigo-700/70 dark:text-indigo-300/70 font-semibold">Confidence</span>
                    <span className="text-indigo-950 dark:text-indigo-50 font-bold">{c.detection_confidence || 0}%</span>
                  </div>
                  <div className="w-full bg-indigo-200 dark:bg-indigo-900/50 rounded-full h-2">
                    <div className="bg-indigo-600 dark:bg-indigo-400 h-2 rounded-full" style={{ width: `${Math.min(100, c.detection_confidence || 0)}%` }}></div>
                  </div>
                </div>
                <div>
                  <span className="block text-indigo-700/70 dark:text-indigo-300/70 font-semibold mb-1">Severity Score</span>
                  <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold ${
                    c.ai_severity === 'CRITICAL' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800' : 
                    c.ai_severity === 'HIGH' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-200 dark:border-orange-800' :
                    'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800'
                  }`}>
                    {c.ai_severity || "LOW"}
                  </span>
                </div>
                <div>
                  <span className="block text-indigo-700/70 dark:text-indigo-300/70 font-semibold mb-1">AI Reasoning</span>
                  <p className="text-indigo-950 dark:text-indigo-50 leading-relaxed bg-white/50 dark:bg-indigo-900/20 p-3 rounded-md border border-indigo-100/50 dark:border-indigo-800/50 text-xs">
                    {c.ai_reasoning || "Defect analyzed via multimodal AI pipeline."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-6">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/50 mb-3">
                  <BrainCircuit className="h-6 w-6 text-indigo-600 dark:text-indigo-400 animate-pulse" />
                </div>
                <p className="text-sm font-medium text-indigo-900 dark:text-indigo-100">Pending AI analysis</p>
                <p className="text-xs text-indigo-700/70 dark:text-indigo-300/70 mt-1">Our AI is analyzing this report.</p>
              </div>
            )}
          </div>

          {/* SLA Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-4 flex items-center text-sm">
              <Clock className="mr-2 h-4 w-4 text-amber-500" /> Resolution SLA
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Expected Resolution:</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {(() => {
                    if (c.sla_predicted_days) return `${c.sla_predicted_days} days`;
                    if (!c.created_at || !c.sla_deadline) return "Not set";
                    const totalMs = new Date(c.sla_deadline).getTime() - new Date(c.created_at).getTime();
                    const days = Math.floor(totalMs / (1000 * 60 * 60 * 24));
                    const hours = Math.floor((totalMs / (1000 * 60 * 60)) % 24);
                    return `${days > 0 ? `${days} days ` : ''}${hours} hours`;
                  })()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Deadline:</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {c.sla_deadline ? new Date(c.sla_deadline).toLocaleString() : "Not set"}
                </span>
              </div>
              <div className="flex justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Time Left:</span>
                <span className={`font-bold ${(() => {
                  if (isVerified || isPendingVerification) return 'text-emerald-600 dark:text-emerald-400';
                  if (timeLeft === 'OVERDUE') return 'text-red-600 dark:text-red-400';
                  
                  if (!c.created_at || !c.sla_deadline) return 'text-emerald-600 dark:text-emerald-400';
                  const totalMs = new Date(c.sla_deadline).getTime() - new Date(c.created_at).getTime();
                  const remainingMs = new Date(c.sla_deadline).getTime() - Date.now();
                  const ratio = remainingMs / totalMs;
                  
                  if (ratio > 0.5) return 'text-emerald-600 dark:text-emerald-400';
                  if (ratio > 0.25) return 'text-yellow-600 dark:text-yellow-400';
                  return 'text-red-600 dark:text-red-400';
                })()}`}>
                  {isVerified ? 'Resolved & Verified' : (isPendingVerification ? 'Repair Completed' : timeLeft)}
                </span>
              </div>
            </div>
          </div>
          
        </div>
      </div>
    </div>
  );
}
