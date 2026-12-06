import { requireAdminDb } from "@/lib/firebase-admin";

export async function checkAndEscalateSLA(complaint: {
  id: string;
  sla_deadline?: string;
  department?: string;
  assigned_to?: string;
  status?: string;
  severity?: string;
}) {
  if (!complaint.sla_deadline || !complaint.department || !complaint.assigned_to)
    return null;
  if (complaint.status === "resolved" || complaint.status === "verified")
    return null;

  const deadline = new Date(complaint.sla_deadline).getTime();
  const now = Date.now();
  if (now <= deadline) return null;

  const adminDb = requireAdminDb();
  const daysOverdue = Math.floor((now - deadline) / (1000 * 60 * 60 * 24));

  const breachesRef = adminDb.collection("sla_breaches");
  const snap = await breachesRef
    .where("complaintId", "==", complaint.id)
    .limit(1)
    .get();

  if (snap.empty) {
    await breachesRef.add({
      complaintId: complaint.id,
      department: complaint.department,
      technicianId: complaint.assigned_to,
      breachedAt: new Date().toISOString(),
      daysOverdue,
      severity: complaint.severity || "MEDIUM",
      resolvedAt: null,
    });
  } else {
    const breachDoc = snap.docs[0];
    await breachesRef.doc(breachDoc.id).update({
      daysOverdue,
    });
  }

  const thirtyDaysAgo = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();
  const [deptSnap, techSnap] = await Promise.all([
    breachesRef
      .where("department", "==", complaint.department)
      .where("breachedAt", ">=", thirtyDaysAgo)
      .get(),
    breachesRef
      .where("technicianId", "==", complaint.assigned_to)
      .where("breachedAt", ">=", thirtyDaysAgo)
      .get(),
  ]);

  const breachCount = deptSnap.size;
  let escalationLevel = "NONE";
  if (breachCount >= 4) escalationLevel = "RED";
  else if (breachCount >= 2) escalationLevel = "ORANGE";
  else if (breachCount === 1) escalationLevel = "YELLOW";

  const techMisses = techSnap.size;
  let techStatus = "OK";
  if (techMisses >= 5) techStatus = "REVIEW";
  else if (techMisses >= 3) techStatus = "WARN";

  return { escalationLevel, breachCount, techStatus, techMisses };
}
