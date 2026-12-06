"use client";

import { useEffect, useState, useRef } from "react";
import { db, storage, auth } from "@/lib/firebase";
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  doc, 
  getCountFromServer, 
  onSnapshot 
} from "firebase/firestore";
import { markInProgress, resolveJob, resumeWork } from "./actions";
import { 
  ArrowLeft, 
  Clock, 
  CheckCircle, 
  BrainCircuit, 
  User, 
  MapPin, 
  AlertTriangle, 
  UploadCloud, 
  FileText, 
  Activity, 
  Info, 
  Image as ImageIcon,
  Play,
  RotateCcw,
  ShieldCheck,
  Loader2
} from "lucide-react";
import Link from "next/link";
import NeedMoreTimeModal from "./NeedMoreTimeModal";
import { getComplaintBeforeImageUrl, getComplaintAfterImageUrl, getStatusDisplay } from "@/lib/complaint-utils";
import { getClientAuthHeaders } from "@/lib/client-auth";

export default function MaintenanceJobDetail({ params }: { params: { id: string } }) {
  const [c, setC] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState<string>("—");
  const [chronicIssue, setChronicIssue] = useState<boolean>(false);

  // Form states for Resolution
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploadedAfterUrl, setUploadedAfterUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [notes, setNotes] = useState("");
  const [updating, setUpdating] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Need More Time modal state
  const [isNeedMoreTimeOpen, setIsNeedMoreTimeOpen] = useState(false);

  // Phase 8: Maintenance Decision Support
  const [mds, setMds] = useState<any>(null);
  const [mdsLoading, setMdsLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Structural campus topology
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
        console.warn("Location topology fetch error:", err);
      }
    }
    loadTopology();
  }, []);

  // 2. Real-time Firestore onSnapshot listener for complaint document
  useEffect(() => {
    const docRef = doc(db, "complaints", params.id);
    const unsubscribe = onSnapshot(
      docRef,
      async (docSnap) => {
        if (docSnap.exists()) {
          const data = { id: docSnap.id, ...docSnap.data() } as any;
          setC(data);

          // Infrastructure Memory Check
          if (data.room_id && data.category) {
            try {
              const qHistory = query(
                collection(db, "asset_history"),
                where("room_id", "==", data.room_id),
                where("category", "==", data.category)
              );
              const countSnap = await getCountFromServer(qHistory);
              if (countSnap.data().count >= 2) {
                setChronicIssue(true);
              }
            } catch {
              setChronicIssue(false);
            }
          }

          // Phase 8: Maintenance Decision Support
          setMdsLoading(true);
          try {
            const headers = await getClientAuthHeaders();
            const mdsRes = await fetch("/api/maintenance-decision", {
              method: "POST",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({ complaint: data }),
            });
            if (mdsRes.ok) {
              setMds(await mdsRes.json());
            }
          } catch {
            // Optional decision support
          } finally {
            setMdsLoading(false);
          }
        } else {
          setC(null);
        }
        setLoading(false);
      },
      (err) => {
        console.error("Job details snapshot error:", err);
        setToast({ message: "Failed to load job details.", type: "error" });
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [params.id]);

  // Countdown timer
  useEffect(() => {
    if (!c || !c.sla_deadline || ["resolved", "verified", "resolved_pending_verification"].includes(c.status)) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const deadline = new Date(c.sla_deadline).getTime();
      const diff = deadline - now;

      if (diff <= 0) {
        setTimeLeft("OVERDUE");
      } else {
        const h = Math.floor(diff / (1000 * 60 * 60));
        const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        setTimeLeft(`${h}h ${m}m`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [c]);

  const handleStart = async () => {
    setUpdating(true);
    setToast(null);
    try {
      await markInProgress(c.id);
      setToast({ message: "Job marked as In Progress.", type: "success" });
    } catch (err: any) {
      setToast({ message: err.message, type: "error" });
    }
    setUpdating(false);
  };

  const handleResume = async () => {
    setUpdating(true);
    setToast(null);
    try {
      await resumeWork(c.id);
      setToast({ message: "Work resumed. Status is now In Progress.", type: "success" });
    } catch (err: any) {
      setToast({ message: err.message, type: "error" });
    }
    setUpdating(false);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setToast({ message: "File must be less than 10MB.", type: "error" });
      return;
    }

    setFile(f);
    const reader = new FileReader();
    reader.onloadend = () => setPreview(reader.result as string);
    reader.readAsDataURL(f);

    // Direct client upload to Firebase Storage with progress tracking
    setIsUploadingPhoto(true);
    setUploadProgress(0);
    const ext = f.name?.split(".").pop() || "jpg";
    const filePath = `complaints/${params.id}/after_${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;

    try {
      const sRef = storageRef(storage, filePath);
      const uploadTask = uploadBytesResumable(sRef, f, { contentType: f.type || "image/jpeg" });

      uploadTask.on(
        "state_changed",
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            const progress = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
            setUploadProgress(progress);
          }
        },
        (uploadErr) => {
          console.warn("Client storage upload failed, server action will handle upload:", uploadErr);
          setIsUploadingPhoto(false);
          setToast({ message: "Browser upload failed. The photo will be uploaded directly through the server action.", type: "error" });
        },
        async () => {
          try {
            const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
            if (downloadUrl && downloadUrl.startsWith("http")) {
              setUploadedAfterUrl(downloadUrl);
              setIsUploadingPhoto(false);
              setToast({ message: "Repair photo uploaded to storage. Ready to complete job.", type: "success" });
            } else {
              throw new Error("Invalid download URL");
            }
          } catch (urlErr) {
            console.warn("Could not retrieve download URL:", urlErr);
            setIsUploadingPhoto(false);
            setToast({ message: "Unable to verify uploaded photo URL. Please try again.", type: "error" });
          }
        }
      );
    } catch (initErr) {
      console.warn("Storage upload init failed:", initErr);
      setIsUploadingPhoto(false);
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingPhoto) {
      return setToast({ message: "Please wait for the repair photo upload to finish.", type: "error" });
    }
    if (!notes.trim()) {
      return setToast({ message: "Please provide repair notes detailing the completed work.", type: "error" });
    }
    if (!file && !uploadedAfterUrl) {
      return setToast({ message: "Please upload and successfully save an After Repair Photo before completing this job.", type: "error" });
    }
    setUpdating(true);
    setToast(null);

    try {
      const formData = new FormData();
      if (file) formData.append("file", file);
      if (uploadedAfterUrl) formData.append("afterPhotoUrl", uploadedAfterUrl);
      formData.append("notes", notes.trim());
      formData.append("beforePhotoUrl", getComplaintBeforeImageUrl(c) || "");
      formData.append("roomId", c.room_id || "");
      formData.append("category", c.category || "General Maintenance");

      const order: Record<string, number> = { CRITICAL: 10, HIGH: 7, MEDIUM: 5, LOW: 3 };
      formData.append("severityScore", (order[c.ai_severity] || 5).toString());

      const res = await resolveJob(c.id, formData);
      if (res.success) {
        setToast({ message: `Job resolved. Submitted for Admin verification.`, type: "success" });
        setFile(null);
        setPreview(null);
        setUploadedAfterUrl(null);
        setUploadProgress(0);
        setNotes("");
      } else {
        setToast({ message: (res as any)?.error || "Failed to submit resolution.", type: "error" });
      }
    } catch (err: any) {
      setToast({ message: err?.message || "Failed to resolve job.", type: "error" });
    }
    setUpdating(false);
  };

  if (loading) return <div className="py-16 text-center text-slate-500">Loading job details...</div>;
  if (!c) return <div className="py-16 text-center text-slate-500">Job not found</div>;

  const locName = c.location || [locations[c.building_id], locations[c.floor_id], locations[c.room_id]].filter(Boolean).join(" > ") || "Campus Location";
  const isOverdue = timeLeft === "OVERDUE";
  const statusInfo = getStatusDisplay(c.status);

  const beforePhoto = getComplaintBeforeImageUrl(c);
  const afterPhoto = getComplaintAfterImageUrl(c);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16 p-4">
      <Link 
        href="/staff/jobs" 
        className="inline-flex items-center text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
      >
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Assigned Jobs
      </Link>

      {/* Chronic Issue Warning */}
      {chronicIssue && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-xl shadow-sm dark:bg-red-950/30 dark:border-red-500 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-red-800 dark:text-red-400">⚠️ Chronic Defect Detected</h3>
            <p className="text-xs text-red-700 dark:text-red-300 mt-1">
              This location has experienced 3+ similar defects in the past 8 months. Recommend thorough structural/utility inspection.
            </p>
          </div>
        </div>
      )}

      {/* Escalated Alert if active */}
      {c.status === "escalated" && (
        <div className="bg-rose-50 border-l-4 border-rose-600 p-4 rounded-r-xl shadow-sm dark:bg-rose-950/30 dark:border-rose-600 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-rose-800 dark:text-rose-400">🚨 High-Priority Escalation</h3>
            <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
              This ticket was escalated by an administrator. Reason: {c.escalation_reason || c.escalationReason || "Urgent attention required."}
            </p>
          </div>
        </div>
      )}

      {/* Need More Time Active Banner */}
      {c.status === "need_more_time" && (
        <div className="bg-orange-50 border-l-4 border-orange-500 p-4 rounded-r-xl shadow-sm dark:bg-orange-950/30 dark:border-orange-500 flex items-start gap-3">
          <Clock className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-bold text-orange-800 dark:text-orange-400">⏳ Need More Time Requested</h3>
            <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
              Reason provided: {c.need_more_time_reason || c.needMoreTimeReason || "Additional curing or part acquisition required."}
            </p>
            <p className="text-[11px] text-orange-600/80 mt-0.5">
              Requested: {c.need_more_time_at ? new Date(c.need_more_time_at).toLocaleString() : "Recently"}
            </p>
          </div>
          <button
            onClick={handleResume}
            disabled={updating}
            className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow transition-colors flex items-center gap-1.5 shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Resume Work</span>
          </button>
        </div>
      )}

      {/* Toast message */}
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

      {/* Header Card */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              c.ai_severity === "CRITICAL" ? "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-400" :
              c.ai_severity === "HIGH" ? "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-400" :
              c.ai_severity === "MEDIUM" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400" :
              "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400"
            }`}>
              {c.ai_severity || "NORMAL"}
            </span>

            <span className="text-xs text-slate-400 font-mono">#{c.id.substring(0, 8)}</span>

            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${statusInfo.badgeClass}`}>
              {statusInfo.label}
            </span>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
            {c.category || "General Maintenance Defect"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {locName}
          </p>
        </div>

        <div className="flex md:flex-col items-center md:items-end gap-3">
          {!["resolved", "verified", "resolved_pending_verification"].includes(c.status) ? (
            <div className={`flex items-center px-4 py-2 rounded-xl border ${
              isOverdue 
                ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50" 
                : "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800"
            }`}>
              <Clock className={`mr-2 h-5 w-5 ${isOverdue ? "animate-pulse text-red-500" : "text-slate-400"}`} />
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-bold text-slate-500">SLA Remaining</span>
                <span className={`text-base font-black leading-none ${isOverdue ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white"}`}>
                  {timeLeft}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center px-4 py-2 rounded-xl border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50">
              <CheckCircle className="mr-2 h-5 w-5" />
              <span className="font-bold text-sm">
                {c.status === "verified" ? "VERIFIED REPAIR" : c.status === "resolved_pending_verification" ? "AWAITING VERIFICATION" : "RESOLVED"}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content Column */}
        <div className="lg:col-span-2 space-y-6">

          {/* Action Resolution Panel */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border-2 border-indigo-100 dark:border-indigo-950/50 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-indigo-500"></div>
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 text-base">
              Operational Workflow
            </h3>

            {/* STATE 1: ASSIGNED */}
            {c.status === "assigned" && (
              <div className="text-center py-6 space-y-4">
                <Activity className="h-12 w-12 text-indigo-500 mx-auto" />
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">
                    Ready to Begin Maintenance
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Review defect details and location. Click below to transition the status to In Progress and notify the administrator.
                  </p>
                </div>
                <button
                  onClick={handleStart}
                  disabled={updating}
                  className="w-full sm:w-auto inline-flex justify-center items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 px-8 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 disabled:opacity-50 transition-colors"
                >
                  {updating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      <span>Starting...</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      <span>Start Work (Mark In Progress)</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* STATE 2: IN_PROGRESS or ESCALATED */}
            {(c.status === "in_progress" || c.status === "escalated") && (
              <div className="space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 flex-wrap gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Active Maintenance in Progress
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsNeedMoreTimeOpen(true)}
                    className="px-3.5 py-1.5 rounded-lg border border-orange-300 dark:border-orange-800 text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Need More Time</span>
                  </button>
                </div>

                <form onSubmit={handleResolve} className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      Upload After Photo (Mandatory Repair Evidence) <span className="text-red-500">*</span>
                    </label>
                    {!preview ? (
                      <div 
                        onClick={() => fileInputRef.current?.click()} 
                        className="flex justify-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 px-6 py-10 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors bg-slate-50/50 dark:bg-slate-950"
                      >
                        <div className="text-center">
                          <UploadCloud className="mx-auto h-12 w-12 text-slate-400" />
                          <div className="mt-3 flex text-xs leading-6 text-slate-600 dark:text-slate-400 justify-center">
                            <span className="font-bold text-indigo-600 hover:text-indigo-500">
                              Upload repair photo
                            </span>
                            <span className="pl-1">or drag and drop</span>
                            <input 
                              ref={fileInputRef} 
                              type="file" 
                              className="sr-only" 
                              accept="image/png, image/jpeg, image/webp" 
                              onChange={handleFile} 
                            />
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">PNG, JPG, WEBP up to 10MB</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 inline-block bg-slate-100 dark:bg-slate-950">
                          <img src={preview} alt="After Preview" className="max-h-64 object-contain rounded-xl" />
                          <button 
                            type="button" 
                            onClick={() => { 
                              setPreview(null); 
                              setFile(null); 
                              setUploadedAfterUrl(null); 
                              setUploadProgress(0); 
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }} 
                            className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 rounded-full text-white text-xs font-bold transition-colors"
                            title="Remove photo"
                          >
                            ✕
                          </button>
                        </div>

                        {/* Upload progress state */}
                        {isUploadingPhoto && (
                          <div className="space-y-1.5 max-w-sm">
                            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 font-medium">
                              <span className="flex items-center gap-1.5">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                                Uploading evidence to cloud...
                              </span>
                              <span className="font-bold text-indigo-600">{uploadProgress}%</span>
                            </div>
                            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-indigo-600 h-full transition-all duration-200 rounded-full" 
                                style={{ width: `${uploadProgress}%` }}
                              ></div>
                            </div>
                          </div>
                        )}

                        {uploadedAfterUrl && (
                          <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/40 w-fit">
                            <CheckCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span>Photo uploaded to storage &amp; verified</span>
                          </div>
                        )}

                        <div>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-500 underline inline-flex items-center gap-1"
                          >
                            Replace with different photo
                          </button>
                          <input 
                            ref={fileInputRef} 
                            type="file" 
                            className="sr-only" 
                            accept="image/png, image/jpeg, image/webp" 
                            onChange={handleFile} 
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                      Repair Notes &amp; Work Performed
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Detail what was fixed, materials applied, or parts replaced..."
                      className="block w-full rounded-xl border border-slate-300 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={updating || isUploadingPhoto || (!file && !uploadedAfterUrl)}
                    className="w-full inline-flex justify-center items-center rounded-xl bg-emerald-600 hover:bg-emerald-700 px-8 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 disabled:opacity-50 disabled:bg-slate-400 transition-colors"
                  >
                    {updating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span>Uploading Evidence & Resolving...</span>
                      </>
                    ) : isUploadingPhoto ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span>Uploading Evidence ({uploadProgress}%)...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-4 w-4 mr-2" />
                        <span>Submit for Verification (Mark as Resolved)</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* STATE 3: NEED_MORE_TIME */}
            {c.status === "need_more_time" && (
              <div className="text-center py-6 space-y-4">
                <Clock className="h-12 w-12 text-orange-500 mx-auto" />
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">
                    Work Paused for Additional Time
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-md mx-auto">
                    Reason: {c.need_more_time_reason || c.needMoreTimeReason}
                  </p>
                </div>
                <button
                  onClick={handleResume}
                  disabled={updating}
                  className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition-colors inline-flex items-center gap-2"
                >
                  <Play className="h-4 w-4" />
                  <span>Resume Work Now</span>
                </button>
              </div>
            )}

            {/* STATE 4: RESOLVED_PENDING_VERIFICATION or RESOLVED */}
            {(c.status === "resolved" || c.status === "resolved_pending_verification") && (
              <div className="space-y-4 text-center sm:text-left">
                <div className="flex flex-col sm:flex-row items-center p-5 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/40 gap-4">
                  <Clock className="h-10 w-10 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="text-base font-bold text-amber-900 dark:text-amber-300">
                      Work Completed — Awaiting Administrator Verification
                    </h4>
                    <p className="text-xs text-green-700 dark:text-green-400 mt-0.5">
                      Repair evidence has been submitted. An administrator will verify the repair.
                    </p>
                  </div>
                </div>

                {c.resolution_notes && (
                  <div className="text-left bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                      Submitted Repair Notes
                    </span>
                    <p className="text-xs text-slate-800 dark:text-slate-200">{c.resolution_notes}</p>
                  </div>
                )}
              </div>
            )}

            {/* STATE 5: VERIFIED */}
            {c.status === "verified" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-center p-5 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-900/40 gap-4">
                  <ShieldCheck className="h-10 w-10 text-emerald-600 shrink-0" />
                  <div>
                    <h4 className="text-base font-bold text-emerald-900 dark:text-emerald-300">
                      Repair Verified by Administrator
                    </h4>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Verified on {c.verified_at ? new Date(c.verified_at).toLocaleString() : "Recent"}
                    </p>
                  </div>
                </div>

                {c.resolution_notes && (
                  <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                      Repair Notes
                    </span>
                    <p className="text-xs text-slate-800 dark:text-slate-200">{c.resolution_notes}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Description Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h3 className="font-bold text-slate-900 dark:text-white mb-2 text-sm">
              Issue Description
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {c.description || "No description provided."}
            </p>
          </div>

          {/* Photographic Evidence (Before & After) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-xs uppercase tracking-wider">
                Before Photo (Reported Evidence)
              </h3>
              {beforePhoto ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  <img 
                    src={beforePhoto} 
                    alt="Before repair" 
                    className="w-full h-48 object-cover" 
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      e.currentTarget.parentElement?.classList.add("flex", "items-center", "justify-center", "text-xs", "text-slate-400", "p-8");
                      e.currentTarget.parentElement!.innerHTML = "Before photo unavailable";
                    }}
                  />
                </div>
              ) : (
                <div className="w-full h-48 bg-slate-50 dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400">
                  <ImageIcon className="h-6 w-6 text-slate-400 mr-2" />
                  <span>No before photo provided</span>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-xs uppercase tracking-wider">
                After Photo (Repair Evidence)
              </h3>
              {afterPhoto ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 relative min-h-[12rem]">
                  <img 
                    src={afterPhoto} 
                    alt="After repair evidence" 
                    className="w-full h-48 object-cover" 
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      const errEl = e.currentTarget.nextElementSibling;
                      if (errEl) {
                        errEl.classList.remove("hidden");
                        errEl.classList.add("flex");
                      }
                    }}
                  />
                  <div className="hidden absolute inset-0 bg-red-50/90 dark:bg-red-950/40 p-4 flex-col items-center justify-center text-center">
                    <AlertTriangle className="h-6 w-6 text-red-500 mb-1" />
                    <span className="text-xs font-bold text-red-700 dark:text-red-400">Repair evidence could not be loaded.</span>
                    <span className="text-[11px] text-red-600/80 mt-0.5">The image URL could not be resolved.</span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-48 bg-slate-50 dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-400 text-center p-4">
                  <span>After repair photo not available</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Info Column */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center text-xs uppercase tracking-wider">
                <MapPin className="mr-2 h-4 w-4 text-slate-400" /> Location
              </h3>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{locName}</p>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-2 flex items-center text-xs uppercase tracking-wider">
                <User className="mr-2 h-4 w-4 text-slate-400" /> Reporter
              </h3>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {c.user_name || "Campus User"}
              </p>
              {c.user_email && <p className="text-xs text-slate-500 mt-0.5">{c.user_email}</p>}
            </div>
          </div>

          {/* Phase 8: Maintenance Decision Support */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-white flex items-center text-xs uppercase tracking-wider">
                <BrainCircuit className="mr-2 h-4 w-4 text-indigo-500" /> Decision Support
              </h3>
              {mds?.priority?.tier && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {mds.priority.tier} ({mds.priority.score}/100)
                </span>
              )}
            </div>
            {mdsLoading && !mds ? (
              <p className="text-xs text-slate-400">Calculating priority guidance...</p>
            ) : mds ? (
              <div className="space-y-2.5 text-xs">
                {Array.isArray(mds.driving_factors) && mds.driving_factors.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-600 dark:text-slate-300 mb-1">Driving Factors</p>
                    <ul className="list-disc list-inside space-y-0.5 text-slate-500 dark:text-slate-400">
                      {mds.driving_factors.map((f: string, idx: number) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {Array.isArray(mds.guidance) && mds.guidance.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-600 dark:text-slate-300 mb-1">Field Guidance</p>
                    <ul className="list-disc list-inside space-y-0.5 text-slate-500 dark:text-slate-400">
                      {mds.guidance.map((g: string, idx: number) => (
                        <li key={idx}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[11px] text-slate-400 italic pt-1 border-t border-slate-100 dark:border-slate-800">
                  {mds.notice || "Recommendation — human review required."}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Decision support unavailable for this ticket.</p>
            )}
          </div>
        </div>
      </div>

      {/* Need More Time Modal */}
      <NeedMoreTimeModal
        complaintId={c.id}
        isOpen={isNeedMoreTimeOpen}
        onClose={() => setIsNeedMoreTimeOpen(false)}
        onSuccess={() => {
          setToast({ message: "Requested more time successfully.", type: "success" });
        }}
      />
    </div>
  );
}
