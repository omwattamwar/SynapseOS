import { getAdminDb } from "@/lib/firebase-admin";

export async function sendNotificationServer(params: {
  userId?: string;
  targetRole?: "admin" | "maintenance" | "student";
  title: string;
  message: string;
  type: string;
  complaintId?: string;
}): Promise<void> {
  const adminDb = getAdminDb();
  if (!adminDb) {
    console.warn("Notification skipped: Firebase Admin DB not configured.");
    return;
  }

  try {
    await adminDb.collection("notifications").add({
      userId: params.userId || null,
      targetRole: params.targetRole || null,
      title: params.title,
      message: params.message,
      type: params.type,
      complaintId: params.complaintId || null,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Failed to create in-app notification:", err);
  }
}
