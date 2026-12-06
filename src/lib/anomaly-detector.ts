import { requireAdminDb } from "@/lib/firebase-admin";

export type Anomaly = {
  type: "category" | "building";
  name: string;
  recentCount: number;
  weeklyAverage: number;
  multiplier: number;
  severity: "minor" | "moderate" | "severe";
};

export async function detectAnomalies(): Promise<Anomaly[]> {
  try {
    const adminDb = requireAdminDb();
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyFiveDaysAgo = new Date(
      now.getTime() - 35 * 24 * 60 * 60 * 1000
    );

    const [snap, bSnap] = await Promise.all([
      adminDb
        .collection("complaints")
        .where("created_at", ">=", thirtyFiveDaysAgo.toISOString())
        .get(),
      adminDb.collection("buildings").get(),
    ]);

    const complaints = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        category:
          typeof data.category === "string" ? data.category : "Unknown",
        building_id:
          typeof data.building_id === "string" ? data.building_id : "Unknown",
        date: new Date(
          String(data.created_at || data.createdAt || now.toISOString())
        ),
      };
    });

    const categoriesRecent: Record<string, number> = {};
    const categoriesHistory: Record<string, number> = {};
    const buildingsRecent: Record<string, number> = {};
    const buildingsHistory: Record<string, number> = {};

    complaints.forEach((c) => {
      if (c.date >= sevenDaysAgo) {
        categoriesRecent[c.category] = (categoriesRecent[c.category] || 0) + 1;
        buildingsRecent[c.building_id] =
          (buildingsRecent[c.building_id] || 0) + 1;
      } else {
        categoriesHistory[c.category] =
          (categoriesHistory[c.category] || 0) + 1;
        buildingsHistory[c.building_id] =
          (buildingsHistory[c.building_id] || 0) + 1;
      }
    });

    const anomalies: Anomaly[] = [];

    const checkAnomalies = (
      recentMap: Record<string, number>,
      historyMap: Record<string, number>,
      type: "category" | "building",
      mapData?: Record<string, string>
    ) => {
      for (const [key, recentCount] of Object.entries(recentMap)) {
        if (recentCount < 5) continue;
        const historyCount = historyMap[key] || 0;
        const weeklyAverage = historyCount / 4.0;
        const effectiveAvg = weeklyAverage === 0 ? 1 : weeklyAverage;
        const multiplier = recentCount / effectiveAvg;

        if (multiplier >= 2) {
          let severity: "minor" | "moderate" | "severe" = "minor";
          if (multiplier >= 4) severity = "severe";
          else if (multiplier >= 3) severity = "moderate";

          anomalies.push({
            type,
            name: mapData ? mapData[key] || key : key,
            recentCount,
            weeklyAverage: Number(weeklyAverage.toFixed(1)),
            multiplier: Number(multiplier.toFixed(1)),
            severity,
          });
        }
      }
    };

    const buildingMap: Record<string, string> = {};
    bSnap.docs.forEach((b) => {
      const name = b.data().name;
      if (typeof name === "string") buildingMap[b.id] = name;
    });

    checkAnomalies(categoriesRecent, categoriesHistory, "category");
    checkAnomalies(buildingsRecent, buildingsHistory, "building", buildingMap);

    return anomalies.sort((a, b) => b.multiplier - a.multiplier);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Anomaly Detection Error:", msg);
    return [];
  }
}
