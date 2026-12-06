"use server";

import { requireAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorAdmin, isActorStaff } from "@/lib/server-auth";
import { uploadEvidenceBuffer } from "@/lib/storage-server-upload";
import { sendNotificationServer } from "@/lib/notifications-server";
import { GoogleGenAI } from "@google/genai";
import { awardPoints } from "@/lib/reward-engine";

async function requireAuthorizedTechnician(complaintId: string) {
  const actor = await getServerActor();
  if (!actor) throw new Error("Not authenticated");
  if (!isActorStaff(actor)) throw new Error("Forbidden: Staff role required");

  const adminDb = requireAdminDb();
  const complaintRef = adminDb.collection("complaints").doc(complaintId);
  const complaintSnap = await complaintRef.get();
  if (!complaintSnap.exists) throw new Error("Complaint not found");

  const data = complaintSnap.data() as Record<string, unknown>;
  const isAssignedTech = data.assigned_to === actor.uid || data.assignedToUid === actor.uid;
  if (!isAssignedTech && !isActorAdmin(actor)) {
    throw new Error("Not authorized. You can only update jobs assigned to your account.");
  }

  return { actor, adminDb, complaintRef, data };
}

export async function markInProgress(complaintId: string) {
  const { actor, complaintRef, data } = await requireAuthorizedTechnician(complaintId);

  const nowIso = new Date().toISOString();
  await complaintRef.update({
    status: "in_progress",
    started_at: nowIso,
    startedAt: nowIso,
    updated_at: nowIso
  });

  await sendNotificationServer({
    title: "Maintenance Work Started",
    message: `${actor.full_name} started work on Complaint #${complaintId.substring(0, 8)} (${String(data.category || "Maintenance")}).`,
    type: "WORK_STARTED",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function requestMoreTime(complaintId: string, reason: string) {
  if (!reason || !reason.trim()) {
    throw new Error("Please provide a reason why additional time is required.");
  }

  const { actor, complaintRef } = await requireAuthorizedTechnician(complaintId);

  const nowIso = new Date().toISOString();
  await complaintRef.update({
    status: "need_more_time",
    need_more_time_reason: reason.trim(),
    needMoreTimeReason: reason.trim(),
    need_more_time_at: nowIso,
    needMoreTimeAt: nowIso,
    updated_at: nowIso
  });

  await sendNotificationServer({
    title: "Technician Requested More Time",
    message: `${actor.full_name} requested more time on Complaint #${complaintId.substring(0, 8)}. Reason: ${reason.trim()}`,
    type: "NEED_MORE_TIME",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function resumeWork(complaintId: string) {
  const { actor, complaintRef } = await requireAuthorizedTechnician(complaintId);

  const nowIso = new Date().toISOString();
  await complaintRef.update({
    status: "in_progress",
    resumed_at: nowIso,
    resumedAt: nowIso,
    updated_at: nowIso
  });

  await sendNotificationServer({
    title: "Maintenance Work Resumed",
    message: `${actor.full_name} resumed work on Complaint #${complaintId.substring(0, 8)}.`,
    type: "WORK_RESUMED",
    targetRole: "admin",
    complaintId
  });

  return { success: true };
}

export async function resolveJob(complaintId: string, formData: FormData) {
  const { actor, adminDb, complaintRef, data: cData } = await requireAuthorizedTechnician(complaintId);

  const file = formData.get("file") as File | null;
  const notes = ((formData.get("notes") as string) || "").trim();
  const beforePhotoUrl = formData.get("beforePhotoUrl") as string;
  const roomId = (formData.get("roomId") as string) || (cData.room_id as string) || "";
  const category = (formData.get("category") as string) || (cData.category as string) || "";

  if (!notes) {
    throw new Error("Repair notes detailing the completed work are required.");
  }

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
    const storagePath = `complaints/${complaintId}/after_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    arrayBuffer = await file.arrayBuffer();
    afterPhotoUrl = await uploadEvidenceBuffer({
      storagePath,
      buffer: Buffer.from(arrayBuffer),
      contentType: file.type || "image/jpeg",
    });
  }

  if (!afterPhotoUrl || !afterPhotoUrl.startsWith("http")) {
    throw new Error("Failed to process repair photo evidence. Valid storage URL is required.");
  }

  let resolutionConfidence = 100;
  const verificationStatus = "pending_verification";
  let reasoningText = "Submitted by technician; awaiting administrator verification.";

  if (process.env.GEMINI_API_KEY && file) {
    try {
      if (!arrayBuffer) arrayBuffer = await file.arrayBuffer();
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `Compare these two images of a campus infrastructure issue. The first is before repair, the second is after repair.
Return JSON strictly in this format: { "resolution_confidence": number (0-100), "verdict": "verified" | "flagged_for_review", "reasoning_text": "string" }.`;

      let beforeBuffer: Buffer | null = null;
      if (beforePhotoUrl && beforePhotoUrl.startsWith("http")) {
        try {
          const res = await fetch(beforePhotoUrl);
          if (res.ok) {
            const ab = await res.arrayBuffer();
            beforeBuffer = Buffer.from(ab);
          }
        } catch {
          // ignore before image fetch fail
        }
      }

      const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [prompt];
      if (beforeBuffer) {
        parts.push({ inlineData: { data: beforeBuffer.toString("base64"), mimeType: "image/jpeg" } });
      }
      parts.push({
        inlineData: {
          data: Buffer.from(arrayBuffer).toString("base64"),
          mimeType: file.type || "image/jpeg",
        },
      });

      const result = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: parts
      });

      const text = result.text || "";
      const jsonStr = text.replace(/```json/g, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(jsonStr);

      resolutionConfidence = parsed.resolution_confidence || 85;
      reasoningText = parsed.reasoning_text || "AI verification analyzed.";
    } catch (aiErr: unknown) {
      console.warn(
        "Gemini vision verification skipped or unavailable:",
        aiErr instanceof Error ? aiErr.message : aiErr
      );
    }
  }

  const nowIso = new Date().toISOString();
  await complaintRef.update({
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

  const verifySnap = await complaintRef.get();
  const verifyData = verifySnap.data() as Record<string, unknown> | undefined;
  const savedUrl = typeof verifyData?.afterPhotoUrl === "string" ? verifyData.afterPhotoUrl : "";
  if (!savedUrl || !savedUrl.startsWith("http")) {
    throw new Error("Database verification failed: After repair photo URL could not be confirmed in Firestore.");
  }

  await sendNotificationServer({
    title: "Repair Completed — Awaiting Verification",
    message: `${actor.full_name} completed repair work on Complaint #${complaintId.substring(0, 8)} (${category || "Maintenance"}). Awaiting administrative verification.`,
    type: "REPAIR_COMPLETED",
    targetRole: "admin",
    complaintId
  });

  if (roomId && category) {
    try {
      await adminDb.collection("asset_history").add({
        room_id: roomId,
        roomId,
        complaint_id: complaintId,
        complaintId,
        category,
        repair_date: nowIso,
        resolution_status: "resolved"
      });
    } catch (historyErr: unknown) {
      console.warn("Asset history write ignored:", historyErr);
    }
  }

  const complaintUserId = (cData.user_id as string | undefined) || null;
  if (complaintUserId) {
    try {
      await awardPoints(complaintUserId, complaintId, "resolve");
    } catch (ptsErr: unknown) {
      console.warn("Points award ignored:", ptsErr);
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
