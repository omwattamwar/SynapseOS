import { requireAdminDb } from "@/lib/firebase-admin";

export async function predictRoomFailures(
  roomId: string
): Promise<{ riskScore: number; reasons: string[] }> {
  try {
    const adminDb = requireAdminDb();
    const [snapCamel, snapSnake, snapComplaints] = await Promise.all([
      adminDb.collection("asset_history").where("roomId", "==", roomId).get(),
      adminDb.collection("asset_history").where("room_id", "==", roomId).get(),
      adminDb.collection("complaints").where("room_id", "==", roomId).get(),
    ]);

    const now = new Date();
    const oneYearAgo = new Date(
      now.getFullYear() - 1,
      now.getMonth(),
      now.getDate()
    );
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const currentMonth = now.getMonth();

    let totalLast12Months = 0;
    let recent90Days = 0;
    let sameMonth = 0;
    const categories = new Set<string>();
    const seenIds = new Set<string>();

    const processDoc = (id: string, data: Record<string, unknown>) => {
      if (seenIds.has(id)) return;
      seenIds.add(id);

      const dateRaw =
        data.date ||
        data.repair_date ||
        data.incident_date ||
        data.createdAt ||
        data.created_at ||
        data.timestamp;
      if (!dateRaw || typeof dateRaw !== "string") return;

      const d = new Date(dateRaw);
      if (isNaN(d.getTime())) return;

      if (d >= oneYearAgo) {
        totalLast12Months++;
        if (d >= ninetyDaysAgo) recent90Days++;
        if (d.getMonth() === currentMonth) sameMonth++;
        if (typeof data.category === "string" && data.category) {
          categories.add(data.category);
        }
      }
    };

    snapCamel.docs.forEach((d) => processDoc(`ah_${d.id}`, d.data()));
    snapSnake.docs.forEach((d) => processDoc(`ah_${d.id}`, d.data()));
    snapComplaints.docs.forEach((d) => processDoc(`c_${d.id}`, d.data()));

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
      reasons.push("Historical seasonal pattern detected in this month");
    }
    if (categories.size > 5) {
      riskScore += 10;
      reasons.push(`Diverse issues (${categories.size} categories)`);
    }

    if (riskScore > 100) riskScore = 100;

    return { riskScore, reasons };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Prediction Error:", msg);
    return { riskScore: 0, reasons: [] };
  }
}
