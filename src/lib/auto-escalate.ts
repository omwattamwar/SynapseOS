import { requireAdminDb } from "@/lib/firebase-admin";
import { calculateBreachProbability } from "./sla-predictor";

export async function checkAndEscalate(complaintId: string): Promise<void> {
  try {
    const adminDb = requireAdminDb();
    const complaintRef = adminDb.collection("complaints").doc(complaintId);
    const snap = await complaintRef.get();
    if (!snap.exists) return;

    const complaint = snap.data() as Record<string, unknown>;
    if (
      typeof complaint.status === "string" &&
      complaint.status.toLowerCase() === "escalated"
    ) {
      return;
    }

    const probability = await calculateBreachProbability(complaint);

    if (probability > 85) {
      const nowIso = new Date().toISOString();
      await complaintRef.update({
        status: "escalated",
        escalatedAt: nowIso,
        escalated_at: nowIso,
        escalationReason: "AUTO: SLA breach probability exceeded 85%",
        escalation_reason: "AUTO: SLA breach probability exceeded 85%",
        updated_at: nowIso,
      });

      await adminDb.collection("notifications").add({
        title: "Auto-Escalation Alert",
        message: `Complaint ${complaintId} has been auto-escalated (SLA Breach Probability: ${probability}%).`,
        type: "ESCALATION",
        userId: null,
        targetRole: "admin",
        target_role: "ADMIN",
        complaintId,
        createdAt: nowIso,
        created_at: nowIso,
        read: false,
      });
    }
  } catch (error) {
    console.error(
      `[Auto-Escalate] Error escalating complaint ${complaintId}:`,
      error
    );
  }
}
