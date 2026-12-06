"use server";

import { requireAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorAdmin, isActorStaff } from "@/lib/server-auth";
import { uploadEvidenceBuffer } from "@/lib/storage-server-upload";
import { revalidatePath } from "next/cache";

async function requireAuthorizedStaff(complaintId: string) {
  const actor = await getServerActor();
  if (!actor) throw new Error("Not authenticated");
  if (!isActorStaff(actor)) throw new Error("Forbidden: Staff access required");

  const adminDb = requireAdminDb();
  const docRef = adminDb.collection("complaints").doc(complaintId);
  const snap = await docRef.get();
  if (!snap.exists) throw new Error("Complaint not found");

  const data = snap.data() as Record<string, unknown>;
  const isAssignedTech = data.assigned_to === actor.uid || data.assignedToUid === actor.uid;
  if (!isAssignedTech && !isActorAdmin(actor)) {
    throw new Error("Unauthorized: Job is not assigned to your account");
  }

  return { docRef };
}

export async function updateJobStatus(
  complaintId: string,
  status: "in_progress" | "resolved"
) {
  const { docRef } = await requireAuthorizedStaff(complaintId);
  const nowIso = new Date().toISOString();

  const updates: Record<string, unknown> = {
    status: status === "resolved" ? "resolved_pending_verification" : status,
    updated_at: nowIso,
  };
  if (status === "resolved") {
    updates.resolved_at = nowIso;
    updates.resolvedAt = nowIso;
  }

  await docRef.update(updates);
  revalidatePath(`/staff/job-detail/${complaintId}`);
  return { success: true };
}

export async function uploadAfterPhoto(complaintId: string, formData: FormData) {
  const { docRef } = await requireAuthorizedStaff(complaintId);

  const file = formData.get("file") as File | null;
  if (!file) throw new Error("File is required");

  const fileExt = file.name ? file.name.split(".").pop() || "jpg" : "jpg";
  const storagePath = `complaints/${complaintId}/after_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
  const arrayBuffer = await file.arrayBuffer();

  const publicUrl = await uploadEvidenceBuffer({
    storagePath,
    buffer: Buffer.from(arrayBuffer),
    contentType: file.type || "image/jpeg",
  });

  await docRef.update({
    afterPhotoUrl: publicUrl,
    after_photo_url: publicUrl,
    afterImageUrl: publicUrl,
    after_image_url: publicUrl,
    updated_at: new Date().toISOString(),
  });

  revalidatePath(`/staff/job-detail/${complaintId}`);
  return { success: true, url: publicUrl };
}

