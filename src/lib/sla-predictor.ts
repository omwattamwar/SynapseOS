import { db } from "@/lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

export async function calculateBreachProbability(complaint: any): Promise<number> {
  if (!complaint.created_at || !complaint.sla_deadline) return 0;
  
  const createdAt = new Date(complaint.created_at).getTime();
  const slaDeadline = new Date(complaint.sla_deadline).getTime();
  const now = Date.now();

  const totalTime = slaDeadline - createdAt;
  const elapsed = now - createdAt;
  
  if (totalTime <= 0) return 100; // Invalid timeframe or already breached significantly

  const timeRatio = Math.min(elapsed / totalTime, 2.0); // Cap at 200%

  let probability = timeRatio * 50; // At 100% elapsed, base is 50%
  if (timeRatio >= 1.0) probability = 85; // If already past deadline, start at 85%

  const severity = (complaint.ai_severity || complaint.severity || 'MEDIUM').toUpperCase();
  const severityWeight: Record<string, number> = { LOW: -10, MEDIUM: 0, HIGH: 10, CRITICAL: 20 };
  probability += severityWeight[severity] || 0;

  const status = (complaint.status || 'open').toLowerCase();
  if (status === 'open' && timeRatio > 0.5) probability += 15; // Not even started
  if (status === 'in_progress') probability -= 10; // Actively being worked on
  if (status === 'resolved' || status === 'verified') probability = 0; // Done

  // Apply Technician Workload
  if (complaint.assigned_to && status !== 'resolved' && status !== 'verified') {
    try {
      const q = query(
        collection(db, 'complaints'),
        where('assigned_to', '==', complaint.assigned_to),
        where('status', 'in', ['open', 'assigned', 'in_progress'])
      );
      const snapshot = await getDocs(q);
      const openCount = snapshot.size;
      if (openCount > 5) {
        const excess = openCount - 5;
        probability += Math.min(excess * 5, 20); // Cap at +20
      }
    } catch (e) {
      console.error("Error fetching technician workload:", e);
    }
  }

  return Math.max(0, Math.min(100, Math.round(probability)));
}
