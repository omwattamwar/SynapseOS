import { db } from "@/lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

export async function predictRoomFailures(roomId: string): Promise<{ riskScore: number; reasons: string[] }> {
  try {
    const q = query(collection(db, "asset_history"), where("roomId", "==", roomId));
    const snap = await getDocs(q);
    
    // Fallback: also check complaints for the room to make it robust
    const q2 = query(collection(db, "complaints"), where("room_id", "==", roomId));
    const snap2 = await getDocs(q2);

    const now = new Date();
    const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const currentMonth = now.getMonth();

    let totalLast12Months = 0;
    let recent90Days = 0;
    let sameMonth = 0;
    const categories = new Set<string>();

    const processDoc = (data: any) => {
      const dateStr = data.date || data.createdAt || data.created_at || data.timestamp;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      if (d >= oneYearAgo) {
        totalLast12Months++;
        if (d >= ninetyDaysAgo) recent90Days++;
        if (d.getMonth() === currentMonth) sameMonth++;
        if (data.category) categories.add(data.category);
      }
    };

    snap.docs.forEach(doc => processDoc(doc.data()));
    snap2.docs.forEach(doc => processDoc(doc.data()));

    let riskScore = 0;
    const reasons: string[] = [];

    if (recent90Days > 0) {
      riskScore += recent90Days * 15;
      reasons.push(`${recent90Days} incident(s) in the last 90 days`);
    }
    if (totalLast12Months > 0) {
      riskScore += totalLast12Months * 5;
      reasons.push(`${totalLast12Months} incident(s) in the last 12 months`);
    }
    if (sameMonth > 0) {
      riskScore += 20;
      reasons.push(`Historical seasonal pattern detected in this month`);
    }
    if (categories.size > 5) {
      riskScore += 10;
      reasons.push(`Diverse issues (${categories.size} categories)`);
    }

    if (riskScore > 100) riskScore = 100;

    return { riskScore, reasons };
  } catch (error: any) {
    console.error("Prediction Error:", error.message);
    return { riskScore: 0, reasons: [] };
  }
}
