import { db } from "@/lib/firebase";
import { collection, getDocs, query, where, Timestamp } from "firebase/firestore";

export type Anomaly = {
  type: 'category' | 'building';
  name: string;
  recentCount: number;
  weeklyAverage: number;
  multiplier: number;
  severity: 'minor' | 'moderate' | 'severe';
};

export async function detectAnomalies(): Promise<Anomaly[]> {
  try {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyFiveDaysAgo = new Date(now.getTime() - 35 * 24 * 60 * 60 * 1000); // 7 + 28

    const q = query(
      collection(db, 'complaints'),
      where('created_at', '>=', thirtyFiveDaysAgo.toISOString())
    );
    const snap = await getDocs(q);
    const complaints = snap.docs.map(d => {
      const data = d.data();
      return {
        category: data.category || 'Unknown',
        building_id: data.building_id || 'Unknown',
        date: new Date(data.created_at || data.createdAt)
      };
    });

    const categoriesRecent: Record<string, number> = {};
    const categoriesHistory: Record<string, number> = {};
    const buildingsRecent: Record<string, number> = {};
    const buildingsHistory: Record<string, number> = {};

    complaints.forEach(c => {
      if (c.date >= sevenDaysAgo) {
        categoriesRecent[c.category] = (categoriesRecent[c.category] || 0) + 1;
        buildingsRecent[c.building_id] = (buildingsRecent[c.building_id] || 0) + 1;
      } else {
        categoriesHistory[c.category] = (categoriesHistory[c.category] || 0) + 1;
        buildingsHistory[c.building_id] = (buildingsHistory[c.building_id] || 0) + 1;
      }
    });

    const anomalies: Anomaly[] = [];

    const checkAnomalies = (recentMap: Record<string, number>, historyMap: Record<string, number>, type: 'category' | 'building', mapData?: Record<string, string>) => {
      for (const [key, recentCount] of Object.entries(recentMap)) {
        if (recentCount < 5) continue; // Minimum threshold
        const historyCount = historyMap[key] || 0;
        const weeklyAverage = historyCount / 4.0;
        
        // If average is 0, we can't easily calculate multiplier. Let's say it's highly anomalous if count >= 5
        const effectiveAvg = weeklyAverage === 0 ? 1 : weeklyAverage;
        const multiplier = recentCount / effectiveAvg;

        if (multiplier >= 2) {
          let severity: 'minor' | 'moderate' | 'severe' = 'minor';
          if (multiplier >= 4) severity = 'severe';
          else if (multiplier >= 3) severity = 'moderate';

          anomalies.push({
            type,
            name: mapData ? (mapData[key] || key) : key,
            recentCount,
            weeklyAverage: Number(weeklyAverage.toFixed(1)),
            multiplier: Number(multiplier.toFixed(1)),
            severity
          });
        }
      }
    };

    // Need building names
    const bSnap = await getDocs(collection(db, 'buildings'));
    const buildingMap: Record<string, string> = {};
    bSnap.docs.forEach(b => buildingMap[b.id] = b.data().name);

    checkAnomalies(categoriesRecent, categoriesHistory, 'category');
    checkAnomalies(buildingsRecent, buildingsHistory, 'building', buildingMap);

    return anomalies.sort((a, b) => b.multiplier - a.multiplier);
  } catch (e: any) {
    console.error("Anomaly Detection Error:", e.message);
    return [];
  }
}
