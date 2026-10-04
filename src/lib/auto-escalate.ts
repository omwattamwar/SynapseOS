import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, addDoc, collection } from "firebase/firestore";
import { calculateBreachProbability } from "./sla-predictor";

export async function checkAndEscalate(complaintId: string): Promise<void> {
  try {
    const complaintRef = doc(db, 'complaints', complaintId);
    const snap = await getDoc(complaintRef);
    if (!snap.exists()) return;
    
    const complaint = snap.data();
    if (complaint.status?.toLowerCase() === 'escalated') return;

    const probability = await calculateBreachProbability(complaint);
    
    if (probability > 85) {
      await updateDoc(complaintRef, {
        status: 'escalated',
        escalatedAt: new Date().toISOString(),
        escalationReason: 'AUTO: SLA breach probability exceeded 85%',
        updated_at: new Date().toISOString()
      });

      // Add a notification document to `notifications` collection for all Admin users
      // Note: We might assume admins listen to 'ADMIN' target role or global.
      await addDoc(collection(db, 'notifications'), {
        title: 'Auto-Escalation Alert',
        message: `Complaint ${complaintId} has been auto-escalated (SLA Breach Probability: ${probability}%).`,
        type: 'ESCALATION',
        target_role: 'ADMIN',
        created_at: new Date().toISOString(),
        read: false
      });
      
      console.log(`[Auto-Escalate] Escalated complaint ${complaintId} with probability ${probability}%`);
    }
  } catch (error) {
    console.error(`[Auto-Escalate] Error escalating complaint ${complaintId}:`, error);
  }
}
