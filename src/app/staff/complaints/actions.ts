"use server";

import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, collection, addDoc } from "firebase/firestore";
import { cookies } from "next/headers";
import { sendNotification, getComplaintAfterImageUrl } from "@/lib/complaint-utils";

function getAdminSession() {
  const sessionCookie = cookies().get("synapseos-session")?.value;
  if (!sessionCookie) {
    return { error: "Authentication required. Please sign in as Administrator." };
  }

  let session: any = null;
  try {
    session = JSON.parse(sessionCookie);
  } catch {
    return { error: "Invalid session. Please sign in again." };
  }

  const staffRole = (session?.staffRole || session?.role || "").toLowerCase();
  const isStaff = session?.accountType === "staff" || session?.role === "staff";
  const isAdmin = staffRole === "admin" || staffRole === "super_admin";

  if (!isStaff || !isAdmin) {
    return { error: "Unauthorized. Only Administrators can perform this action." };
  }

  return { session };
}

interface AssignTechnicianParams {
  complaintId: string;
  technicianId: string;
}

export async function assignTechnicianAction({ complaintId, technicianId }: AssignTechnicianParams) {
  try {
    const authCheck = getAdminSession();
    if (authCheck.error) return { success: false, error: authCheck.error };
    const session = authCheck.session;

    if (!complaintId || !technicianId) {
      return { success: false, error: "Missing required parameters (complaintId and technicianId)." };
    }

    // Fetch technician profile from Firestore
    const techDocRef = doc(db, "profiles", technicianId);
    const techSnap = await getDoc(techDocRef);
    if (!techSnap.exists()) {
      return { success: false, error: "Selected technician profile does not exist." };
    }

    const tech = techSnap.data();
    if (tech.disabled) {
      return { success: false, error: "Selected technician account is inactive." };
    }

    const techName = tech.full_name || tech.name || "Technician";
    const techEmail = tech.email || "";
    const techDept = tech.department || "General Maintenance";

    // Fetch complaint document
    const complaintRef = doc(db, "complaints", complaintId);
    const complaintSnap = await getDoc(complaintRef);
    if (!complaintSnap.exists()) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data();
    const nowIso = new Date().toISOString();
    const adminUid = session.uid || "admin";
    const adminName = session.full_name || "Administrator";

    await updateDoc(complaintRef, {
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

    // Send notification
    await sendNotification({
      title: "New Maintenance Job Assigned",
      message: `Job #${complaintId.substring(0, 8)} (${complaintData.category || "General Maintenance"}) assigned to you at ${complaintData.location || complaintData.building || "Campus"}.`,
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
  } catch (err: any) {
    console.error("Assign Technician Action Error:", err);
    return { success: false, error: err?.message || "Failed to assign technician." };
  }
}

export async function escalateComplaintAction({ complaintId, reason }: { complaintId: string; reason: string }) {
  try {
    const authCheck = getAdminSession();
    if (authCheck.error) return { success: false, error: authCheck.error };
    const session = authCheck.session;

    if (!complaintId) return { success: false, error: "Missing complaintId." };
    if (!reason || !reason.trim()) return { success: false, error: "An escalation reason is required." };

    const complaintRef = doc(db, "complaints", complaintId);
    const complaintSnap = await getDoc(complaintRef);
    if (!complaintSnap.exists()) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data();
    const nowIso = new Date().toISOString();
    const adminUid = session.uid || "admin";
    const adminName = session.full_name || "Administrator";

    await updateDoc(complaintRef, {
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

    // Notify assigned technician if assigned
    const assignedTechId = complaintData.assigned_to || complaintData.assignedToUid;
    if (assignedTechId) {
      await sendNotification({
        title: "Complaint Escalated by Admin",
        message: `Job #${complaintId.substring(0, 8)} (${complaintData.category}) has been escalated. Reason: ${reason.trim()}`,
        type: "ESCALATION",
        userId: assignedTechId,
        targetRole: "maintenance",
        complaintId
      });
    }

    return { success: true, complaintId };
  } catch (err: any) {
    console.error("Escalate Complaint Error:", err);
    return { success: false, error: err?.message || "Failed to escalate complaint." };
  }
}

export async function markComplaintAsSpamAction({ complaintId, reason }: { complaintId: string; reason: string }) {
  try {
    const authCheck = getAdminSession();
    if (authCheck.error) return { success: false, error: authCheck.error };
    const session = authCheck.session;

    if (!complaintId) return { success: false, error: "Missing complaintId." };
    if (!reason || !reason.trim()) return { success: false, error: "A spam reason is required." };

    const complaintRef = doc(db, "complaints", complaintId);
    const complaintSnap = await getDoc(complaintRef);
    if (!complaintSnap.exists()) {
      return { success: false, error: "Complaint not found." };
    }

    const nowIso = new Date().toISOString();
    const adminUid = session.uid || "admin";
    const adminName = session.full_name || "Administrator";

    await updateDoc(complaintRef, {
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

    return { success: true, complaintId };
  } catch (err: any) {
    console.error("Mark Spam Error:", err);
    return { success: false, error: err?.message || "Failed to mark complaint as spam." };
  }
}

export async function verifyRepairAction(complaintId: string) {
  try {
    const authCheck = getAdminSession();
    if (authCheck.error) return { success: false, error: authCheck.error };
    const session = authCheck.session;

    if (!complaintId) {
      return { success: false, error: "Missing complaintId." };
    }

    const complaintRef = doc(db, "complaints", complaintId);
    const complaintSnap = await getDoc(complaintRef);
    if (!complaintSnap.exists()) {
      return { success: false, error: "Complaint not found." };
    }

    const complaintData = complaintSnap.data();

    // Guard: Must have valid After Repair Photo evidence
    const afterPhotoUrl = getComplaintAfterImageUrl(complaintData);
    if (!afterPhotoUrl || !afterPhotoUrl.startsWith("http")) {
      return {
        success: false,
        error: "Repair verification requires valid After Repair Photo evidence. No valid photo was found."
      };
    }

    // Guard: Only resolved complaints awaiting verification can be verified
    if (complaintData.status !== "resolved_pending_verification" && complaintData.status !== "resolved") {
      return {
        success: false,
        error: `Cannot verify repair: Complaint status is '${complaintData.status}'. Only resolved complaints can be verified.`
      };
    }

    const nowIso = new Date().toISOString();
    const adminUid = session.uid || "admin";
    const adminName = session.full_name || "Administrator";

    await updateDoc(complaintRef, {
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

    // Update Room Health if room_id is present
    if (complaintData.room_id) {
      try {
        const roomRef = doc(db, "rooms", complaintData.room_id);
        const roomSnap = await getDoc(roomRef);
        if (roomSnap.exists()) {
          const room = roomSnap.data();
          const currentHealth = room.health_score || 80;
          const newHealth = Math.min(100, currentHealth + 10);
          await updateDoc(roomRef, { health_score: newHealth });
        }
      } catch (roomErr: any) {
        console.warn("Optional room health update ignored:", roomErr?.message || roomErr);
      }
    }

    // Notify technician that repair was verified
    const assignedTechId = complaintData.assigned_to || complaintData.assignedToUid;
    if (assignedTechId) {
      await sendNotification({
        title: "Repair Verified by Administrator",
        message: `Job #${complaintId.substring(0, 8)} (${complaintData.category}) repair has been verified by ${adminName}.`,
        type: "VERIFIED",
        userId: assignedTechId,
        targetRole: "maintenance",
        complaintId
      });
    }

    // Notify student reporter that complaint is verified & closed
    if (complaintData.user_id) {
      try {
        await sendNotification({
          title: "Complaint Resolved & Verified",
          message: `Your complaint #${complaintId.substring(0, 8)} (${complaintData.category || "Maintenance"}) has been verified and closed by campus administration.`,
          type: "VERIFIED",
          userId: complaintData.user_id,
          targetRole: "student",
          complaintId
        });
      } catch (reporterNotifErr) {
        console.warn("Reporter verification notification skipped:", reporterNotifErr);
      }
    }

    return { success: true, complaintId };
  } catch (err: any) {
    console.error("Verify Repair Action Error:", err);
    return { success: false, error: err?.message || "Failed to verify repair." };
  }
}
