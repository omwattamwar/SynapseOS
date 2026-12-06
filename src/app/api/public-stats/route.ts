import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Public statistics service requires Firebase Admin SDK credentials to aggregate data securely without exposing user records.",
        },
        { status: 503 }
      );
    }

    const [complaintsSnap, buildingsSnap, roomsSnap] = await Promise.all([
      adminDb.collection("complaints").get(),
      adminDb.collection("buildings").get(),
      adminDb.collection("rooms").get(),
    ]);

    const complaints = complaintsSnap.docs.map((d) => d.data());

    const buildingMap: Record<string, string> = {};
    buildingsSnap.docs.forEach((b) => {
      const name = b.data().name;
      if (typeof name === "string") buildingMap[b.id] = name;
    });

    let resolvedCount = 0;
    let totalResolutionTimeMs = 0;
    let timedResolvedCount = 0;
    const complaintsByBuildingRaw: Record<string, number> = {};
    const categoriesRaw: Record<string, number> = {};

    complaints.forEach((c) => {
      if (c.status === "resolved" || c.status === "verified") {
        resolvedCount++;
        if (c.created_at && c.updated_at) {
          const created = new Date(c.created_at || c.createdAt).getTime();
          const resolved = new Date(c.updated_at).getTime();
          const diff = resolved - created;
          if (diff > 0) {
            totalResolutionTimeMs += diff;
            timedResolvedCount++;
          }
        }
      }

      const bName = buildingMap[c.building_id] || "Unknown Building";
      complaintsByBuildingRaw[bName] =
        (complaintsByBuildingRaw[bName] || 0) + 1;

      const cat = typeof c.category === "string" ? c.category : "Other";
      categoriesRaw[cat] = (categoriesRaw[cat] || 0) + 1;
    });

    const totalComplaints = complaints.length;
    const resolutionRate =
      totalComplaints > 0
        ? Math.round((resolvedCount / totalComplaints) * 100)
        : 0;
    const avgResolutionHours =
      timedResolvedCount > 0
        ? Number(
            (totalResolutionTimeMs / timedResolvedCount / (1000 * 60 * 60)).toFixed(
              1
            )
          )
        : 0;

    let totalRoomHealth = 0;
    let roomCount = 0;
    roomsSnap.docs.forEach((r) => {
      const h = r.data().health_score;
      if (typeof h === "number") {
        totalRoomHealth += h;
        roomCount++;
      }
    });
    const campusHealthScore =
      roomCount > 0 ? Math.round(totalRoomHealth / roomCount) : 100;

    const complaintsByBuilding = Object.entries(complaintsByBuildingRaw)
      .map(([building, count]) => ({ building, count }))
      .sort((a, b) => b.count - a.count);

    const topCategories = Object.entries(categoriesRaw)
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return NextResponse.json({
      totalComplaints,
      resolutionRate,
      avgResolutionHours,
      campusHealthScore,
      complaintsByBuilding,
      topCategories,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Public Stats API Error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
