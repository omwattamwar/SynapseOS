"use server";

import { requireAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorAdmin } from "@/lib/server-auth";
import { sendNotificationServer } from "@/lib/notifications-server";
import { getComplaintAfterImageUrl } from "@/lib/complaint-utils";
import { awardPoints, deductPointsAndTrust } from "@/lib/reward-engine";

async function requireAdminActor() {
  const actor = await getServerActor();
  if (!actor) {
    return { error: "Authentication required. Please sign in as Administrator." } as const;
  }
  if (!isActorAdmin(actor)) {
    return { error: "Unauthorized. Only Administrators can perform this action." } as const;
  }
  return { actor } as const;
}

interface AssignTechnicianParams {
  complaintId: string;
  technicianId: string;
}

export async function assignTechnicianAction({ complaintId, technicianId }: AssignTechnicianParams) {
  try {
    const authCheck = await requireAdminActor();
    if ("error" in authCheck) return { success: false, error: authCheck.error };
    const { actor } = authCheck;

    if (!complaintId || !technicianId) {
      return { success: false, error: "Missing required parameters (complaintId and technicianId)." };
    }

    const adminDb = requireAdminDb();
    const techSnap = await adminDb.collection("profiles").doc(technicianId).get();
    if (!techSnap.exists) {
      return { success: false, error: "Selected technician profile does not exist." };
    }

    const tech = techSnap.data() as Record<string, unknown>;
    if (tech.disabled) {
      return { success: false, error: "Selected technician account is inactive." };
    }

    const techName = (tech.full_name as string) || (tech.name as string) || "Technician";
    const techEmail = (tech.email as string) || "";
    const techDept = (tech.department as string) || "General Maintenance";

    const complaintRef = adminDb.collection("complaints").doc(complaintId);
    const complaintSnap = await complaintRef.get();
    if (!complaintSnap.exists) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data() as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const adminUid = actor.uid;
    const adminName = actor.full_name || "Administrator";

    await complaintRef.update({
      assigned_to: technicianId,
      assignedToUid: technicianId,
      assigned_to_name: techName,
      assignedToName: techName,
      assignedTechnicianName: techName,
      technician_name: techName,
      assigned_to_email: techEmail,
      assignedToEmail: techEmail,
      assignedTechnicianEmail: techEmail,
      technician_email: techEmail,
      assigned_to_dept: techDept,
      assignedToDepartment: techDept,
      assignedTechnicianDepartment: techDept,
      assigned_at: nowIso,
      assignedAt: nowIso,
      assigned_by_uid: adminUid,
      assignedByUid: adminUid,
      assigned_by_name: adminName,
      assignedByName: adminName,
      assignedBy: adminName,
      status: "assigned",
      updated_at: nowIso
    });

    await sendNotificationServer({
      title: "New Maintenance Job Assigned",
      message: `Job #${complaintId.substring(0, 8)} (${String(complaintData.category || "General Maintenance")}) assigned to you at ${String(complaintData.location || complaintData.building || "Campus")}.`,
      type: "ASSIGNMENT",
      userId: technicianId,
      targetRole: "maintenance",
      complaintId
    });

    return {
      success: true,
      complaintId,
      assignedToName: techName,
      assignedToDepartment: techDept
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to assign technician.";
    console.error("Assign Technician Action Error:", message);
    return { success: false, error: message };
  }
}

export async function escalateComplaintAction({ complaintId, reason }: { complaintId: string; reason: string }) {
  try {
    const authCheck = await requireAdminActor();
    if ("error" in authCheck) return { success: false, error: authCheck.error };
    const { actor } = authCheck;

    if (!complaintId) return { success: false, error: "Missing complaintId." };
    if (!reason || !reason.trim()) return { success: false, error: "An escalation reason is required." };

    const adminDb = requireAdminDb();
    const complaintRef = adminDb.collection("complaints").doc(complaintId);
    const complaintSnap = await complaintRef.get();
    if (!complaintSnap.exists) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data() as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const adminUid = actor.uid;
    const adminName = actor.full_name || "Administrator";

    await complaintRef.update({
      status: "escalated",
      escalation_reason: reason.trim(),
      escalationReason: reason.trim(),
      escalated_at: nowIso,
      escalatedAt: nowIso,
      escalated_by_uid: adminUid,
      escalatedByUid: adminUid,
      escalated_by_name: adminName,
      escalatedByName: adminName,
      updated_at: nowIso
    });

    const assignedTechId = (complaintData.assigned_to || complaintData.assignedToUid) as string | undefined;
    if (assignedTechId) {
      await sendNotificationServer({
        title: "Complaint Escalated by Admin",
        message: `Job #${complaintId.substring(0, 8)} (${String(complaintData.category || "Maintenance")}) has been escalated. Reason: ${reason.trim()}`,
        type: "ESCALATION",
        userId: assignedTechId,
        targetRole: "maintenance",
        complaintId
      });
    }

    return { success: true, complaintId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to escalate complaint.";
    console.error("Escalate Complaint Error:", message);
    return { success: false, error: message };
  }
}

export async function markComplaintAsSpamAction({ complaintId, reason }: { complaintId: string; reason: string }) {
  try {
    const authCheck = await requireAdminActor();
    if ("error" in authCheck) return { success: false, error: authCheck.error };
    const { actor } = authCheck;

    if (!complaintId) return { success: false, error: "Missing complaintId." };
    if (!reason || !reason.trim()) return { success: false, error: "A spam reason is required." };

    const adminDb = requireAdminDb();
    const complaintRef = adminDb.collection("complaints").doc(complaintId);
    const complaintSnap = await complaintRef.get();
    if (!complaintSnap.exists) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data() as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const adminUid = actor.uid;
    const adminName = actor.full_name || "Administrator";

    await complaintRef.update({
      status: "spam",
      is_spam: true,
      isSpam: true,
      spam_reason: reason.trim(),
      spamReason: reason.trim(),
      spam_at: nowIso,
      spamAt: nowIso,
      spam_by_uid: adminUid,
      spamByUid: adminUid,
      spam_by_name: adminName,
      spamByName: adminName,
      updated_at: nowIso
    });

    const reporterId = complaintData.user_id as string | undefined;
    if (reporterId) {
      try {
        await deductPointsAndTrust(reporterId, complaintId);
      } catch (penaltyErr) {
        console.warn("Spam penalty adjustment skipped:", penaltyErr);
      }
    }

    return { success: true, complaintId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to mark complaint as spam.";
    console.error("Mark Spam Error:", message);
    return { success: false, error: message };
  }
}

export async function verifyRepairAction(complaintId: string) {
  try {
    const authCheck = await requireAdminActor();
    if ("error" in authCheck) return { success: false, error: authCheck.error };
    const { actor } = authCheck;

    if (!complaintId) {
      return { success: false, error: "Missing complaintId." };
    }

    const adminDb = requireAdminDb();
    const complaintRef = adminDb.collection("complaints").doc(complaintId);
    const complaintSnap = await complaintRef.get();
    if (!complaintSnap.exists) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data() as Record<string, unknown>;

    const afterPhotoUrl = getComplaintAfterImageUrl(complaintData);
    if (!afterPhotoUrl || !afterPhotoUrl.startsWith("http")) {
      return {
        success: false,
        error: "Repair verification requires valid After Repair Photo evidence. No valid photo was found."
      };
    }

    if (complaintData.status !== "resolved_pending_verification" && complaintData.status !== "resolved") {
      return {
        success: false,
        error: `Cannot verify repair: Complaint status is '${String(complaintData.status)}'. Only resolved complaints can be verified.`
      };
    }

    const nowIso = new Date().toISOString();
    const adminUid = actor.uid;
    const adminName = actor.full_name || "Administrator";

    await complaintRef.update({
      status: "verified",
      verification_status: "verified",
      verified_at: nowIso,
      verifiedAt: nowIso,
      verified_by_uid: adminUid,
      verifiedByUid: adminUid,
      verified_by_name: adminName,
      verifiedByName: adminName,
      updated_at: nowIso
    });

    const roomId = complaintData.room_id as string | undefined;
    if (roomId) {
      try {
        const roomRef = adminDb.collection("rooms").doc(roomId);
        const roomSnap = await roomRef.get();
        if (roomSnap.exists) {
          const room = roomSnap.data() as Record<string, unknown>;
          const currentHealth = typeof room.health_score === "number" ? room.health_score : 80;
          const newHealth = Math.min(100, currentHealth + 10);
          await roomRef.update({ health_score: newHealth });
        }
      } catch (roomErr) {
        console.warn("Optional room health update ignored:", roomErr);
      }
    }

    const assignedTechId = (complaintData.assigned_to || complaintData.assignedToUid) as string | undefined;
    if (assignedTechId) {
      await sendNotificationServer({
        title: "Repair Verified by Administrator",
        message: `Job #${complaintId.substring(0, 8)} (${String(complaintData.category || "Maintenance")}) repair has been verified by ${adminName}.`,
        type: "VERIFIED",
        userId: assignedTechId,
        targetRole: "maintenance",
        complaintId
      });
    }

    const reporterId = complaintData.user_id as string | undefined;
    if (reporterId) {
      if (!complaintData.is_spam) {
        try {
          await awardPoints(reporterId, complaintId, "verify");
        } catch (ptsErr) {
          console.warn("Verify bonus points skipped:", ptsErr);
        }
      }

      await sendNotificationServer({
        title: "Complaint Resolved & Verified",
        message: `Your complaint #${complaintId.substring(0, 8)} (${String(complaintData.category || "Maintenance")}) has been verified and closed by campus administration.`,
        type: "VERIFIED",
        userId: reporterId,
        targetRole: "student",
        complaintId
      });
    }

    return { success: true, complaintId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to verify repair.";
    console.error("Verify Repair Action Error:", message);
    return { success: false, error: message };
  }
}
