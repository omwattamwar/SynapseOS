"use server";

import { db, storage } from "@/lib/firebase";
import { doc, getDoc, updateDoc, addDoc, collection } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { cookies } from "next/headers";
import { GoogleGenAI } from "@google/genai";
import { awardPoints } from "@/lib/reward-engine";
import { sendNotification } from "@/lib/complaint-utils";

function getTechnicianUser() {
  const sessionStr = cookies().get("synapseos-session")?.value;
  const session = sessionStr ? JSON.parse(sessionStr) : null;
  const user = { id: session?.uid, name: session?.full_name || "Technician" };
  if (!user?.id) throw new Error("Not authenticated");
  return user;
}

export async function markInProgress(complaintId: string) {
  const user = getTechnicianUser();

  const complaintRef = doc(db, "complaints", complaintId);
  const complaintSnap = await getDoc(complaintRef);

  if (!complaintSnap.exists()) throw new Error("Complaint not found");
  const data = complaintSnap.data();
  if (data.assigned_to !== user.id && data.assignedToUid !== user.id) {
    throw new Error("Not authorized. You can only update jobs assigned to your account.");
  }

  const nowIso = new Date().toISOString();
  await updateDoc(complaintRef, {
    status: "in_progress",
    started_at: nowIso,
    startedAt: nowIso,
    updated_at: nowIso
  });

  // Notify Admin
  await sendNotification({
    title: "Maintenance Work Started",
    message: `${user.name} started work on Complaint #${complaintId.substring(0, 8)} (${data.category || "Maintenance"}).`,
    type: "WORK_STARTED",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function requestMoreTime(complaintId: string, reason: string) {
  const user = getTechnicianUser();

  if (!reason || !reason.trim()) {
    throw new Error("Please provide a reason why additional time is required.");
  }

  const complaintRef = doc(db, "complaints", complaintId);
  const complaintSnap = await getDoc(complaintRef);

  if (!complaintSnap.exists()) throw new Error("Complaint not found");
  const data = complaintSnap.data();
  if (data.assigned_to !== user.id && data.assignedToUid !== user.id) {
    throw new Error("Not authorized. You can only update jobs assigned to your account.");
  }

  const nowIso = new Date().toISOString();
  await updateDoc(complaintRef, {
    status: "need_more_time",
    need_more_time_reason: reason.trim(),
    needMoreTimeReason: reason.trim(),
    need_more_time_at: nowIso,
    needMoreTimeAt: nowIso,
    updated_at: nowIso
  });

  // Notify Admin
  await sendNotification({
    title: "Technician Requested More Time",
    message: `${user.name} requested more time on Complaint #${complaintId.substring(0, 8)}. Reason: ${reason.trim()}`,
    type: "NEED_MORE_TIME",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function resumeWork(complaintId: string) {
  const user = getTechnicianUser();

  const complaintRef = doc(db, "complaints", complaintId);
  const complaintSnap = await getDoc(complaintRef);

  if (!complaintSnap.exists()) throw new Error("Complaint not found");
  const data = complaintSnap.data();
  if (data.assigned_to !== user.id && data.assignedToUid !== user.id) {
    throw new Error("Not authorized. You can only update jobs assigned to your account.");
  }

  const nowIso = new Date().toISOString();
  await updateDoc(complaintRef, {
    status: "in_progress",
    resumed_at: nowIso,
    resumedAt: nowIso,
    updated_at: nowIso
  });

  // Notify Admin
  await sendNotification({
    title: "Maintenance Work Resumed",
    message: `${user.name} resumed work on Complaint #${complaintId.substring(0, 8)}.`,
    type: "WORK_RESUMED",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function resolveJob(complaintId: string, formData: FormData) {
  const user = getTechnicianUser();

  const file = formData.get("file") as File | null;
  const notes = ((formData.get("notes") as string) || "").trim();
  const beforePhotoUrl = formData.get("beforePhotoUrl") as string;
  const roomId = formData.get("roomId") as string;
  const category = formData.get("category") as string;
  const severityScore = parseInt((formData.get("severityScore") as string) || "5", 10);

  if (!notes) {
    throw new Error("Repair notes detailing the completed work are required.");
  }

  // Verify ownership
  const complaintRef = doc(db, "complaints", complaintId);
  const complaintSnap = await getDoc(complaintRef);
  if (!complaintSnap.exists()) throw new Error("Complaint not found");
  const cData = complaintSnap.data();
  if (cData.assigned_to !== user.id && cData.assignedToUid !== user.id) {
    throw new Error("Not authorized. You can only update jobs assigned to your account.");
  }

  // 1. Process After Photo: strictly require valid HTTP storage URL
  let afterPhotoUrl: string | null = (formData.get("afterPhotoUrl") as string | null) || null;
  if (afterPhotoUrl && !afterPhotoUrl.startsWith("http")) {
    afterPhotoUrl = null;
  }

  let arrayBuffer: ArrayBuffer | null = null;
  if (!afterPhotoUrl) {
    if (!file || file.size === 0) {
      throw new Error("After repair photo is mandatory.");
    }

    const fileExt = file.name ? file.name.split(".").pop() || "jpg" : "jpg";
    const fileName = `complaints/${complaintId}/after_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    const storageRef = ref(storage, fileName);
    arrayBuffer = await file.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    await uploadBytes(storageRef, buffer, { contentType: file.type || "image/jpeg" });
    afterPhotoUrl = await getDownloadURL(storageRef);
  }

  if (!afterPhotoUrl || !afterPhotoUrl.startsWith("http")) {
    throw new Error("Failed to process repair photo evidence. Valid storage URL is required.");
  }

  // 2. Optional Gemini Vision Verification Pipeline
  let resolutionConfidence = 100;
  let verificationStatus = "pending_verification";
  let reasoningText = "Submitted by technician; awaiting administrator verification.";

  if (process.env.GEMINI_API_KEY && file) {
    try {
      if (!arrayBuffer) arrayBuffer = await file.arrayBuffer();
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `Compare these two images of a campus infrastructure issue. The first is before repair, the second is after repair. 
Return JSON strictly in this format: { "resolution_confidence": number (0-100), "verdict": "verified" | "flagged_for_review", "reasoning_text": "string" }.`;

      let beforeBuffer: Buffer | null = null;
      if (beforePhotoUrl) {
        try {
          const res = await fetch(beforePhotoUrl);
          const ab = await res.arrayBuffer();
          beforeBuffer = Buffer.from(ab);
        } catch {
          // ignore before image fetch fail
        }
      }

      const parts: any[] = [prompt];
      if (beforeBuffer) {
        parts.push({ inlineData: { data: beforeBuffer.toString("base64"), mimeType: "image/jpeg" } });
      }
      parts.push({ inlineData: { data: Buffer.from(arrayBuffer).toString("base64"), mimeType: file.type } });

      const result = await ai.models.generateContent({
        model: "gemini-1.5-flash-latest",
        contents: parts
      });

      const text = result.text || "";
      const jsonStr = text.replace(/```json/g, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(jsonStr);

      resolutionConfidence = parsed.resolution_confidence || 85;
      reasoningText = parsed.reasoning_text || "AI verification analyzed.";
    } catch (aiErr: any) {
      console.warn("Gemini vision verification skipped or unavailable:", aiErr?.message);
    }
  }

  // 3. Update Complaint Document (writing all canonical + alias fields)
  const nowIso = new Date().toISOString();
  await updateDoc(complaintRef, {
    after_image_url: afterPhotoUrl,
    after_photo_url: afterPhotoUrl,
    afterImageUrl: afterPhotoUrl,
    afterPhotoUrl: afterPhotoUrl,
    resolution_notes: notes,
    resolutionNotes: notes,
    resolution_confidence: resolutionConfidence,
    verification_status: "pending",
    verificationStatus: "pending",
    status: "resolved_pending_verification",
    resolved_at: nowIso,
    resolvedAt: nowIso,
    updated_at: nowIso
  });

  // Read-back verification to guarantee persistent storage in Firestore
  const verifySnap = await getDoc(complaintRef);
  const verifyData = verifySnap.data();
  if (!verifyData?.afterPhotoUrl || !verifyData.afterPhotoUrl.startsWith("http")) {
    throw new Error("Database verification failed: After repair photo URL could not be confirmed in Firestore.");
  }

  // Notify Admin for Verification
  try {
    await sendNotification({
      title: "Repair Completed — Awaiting Verification",
      message: `${user.name} completed repair work on Complaint #${complaintId.substring(0, 8)}. Awaiting administrative verification.`,
      type: "REPAIR_COMPLETED",
      targetRole: "admin",
      complaintId
    });
  } catch (notifErr) {
    console.warn("Failed to notify admin on job resolution:", notifErr);
  }

  // 4. Update asset_history (Infrastructure Memory)
  if (roomId && category) {
    try {
      await addDoc(collection(db, "asset_history"), {
        room_id: roomId,
        complaint_id: complaintId,
        category: category,
        repair_date: nowIso,
        resolution_status: "resolved"
      });
    } catch (historyErr: any) {
      console.warn("Asset history write ignored:", historyErr?.message);
    }
  }

  // 5. Notify Administrator that complaint was resolved
  await sendNotification({
    title: "Complaint Resolved by Technician",
    message: `${user.name} completed repair for Complaint #${complaintId.substring(0, 8)} (${category}). Awaiting verification.`,
    type: "COMPLAINT_RESOLVED",
    targetRole: "admin",
    complaintId
  });

  // 6. Award Points to Reporter if available
  const complaintUserId = cData.user_id || null;
  if (complaintUserId) {
    try {
      await awardPoints(complaintUserId, complaintId, "resolve");
    } catch (ptsErr: any) {
      console.warn("Points award ignored:", ptsErr?.message);
    }
  }

  return {
    success: true,
    confidence: resolutionConfidence,
    verificationStatus,
    reasoning: reasoningText,
    afterPhotoUrl
  };
}
