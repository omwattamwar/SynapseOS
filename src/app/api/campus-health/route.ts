import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { getServerActor } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Firebase Admin SDK is not configured. Unable to load campus-wide health summary.",
        },
        { status: 503 }
      );
    }

    const [bSnap, fSnap, rSnap, cSnap] = await Promise.all([
      adminDb.collection("buildings").get(),
      adminDb.collection("floors").get(),
      adminDb.collection("rooms").get(),
      adminDb.collection("complaints").get(),
    ]);

    const buildings = bSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const floors = fSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const rooms = rSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Return ONLY sanitized complaint health attributes (never expose reporter PII to other students/faculty)
    const sanitizedComplaints = cSnap.docs.map((d) => {
      const c = d.data() as Record<string, unknown>;
      const isMine = c.user_id === actor.uid;
      return {
        id: d.id,
        building_id: c.building_id || null,
        building: c.building || null,
        floor_id: c.floor_id || null,
        room_id: c.room_id || null,
        room: c.room || null,
        location: c.location || null,
        category: c.category || "Other",
        status: c.status || "submitted",
        ai_severity: c.ai_severity || "MEDIUM",
        created_at: c.created_at || null,
        updated_at: c.updated_at || null,
        state_reconciliation: c.state_reconciliation || null,
        uncertainty_assessment: c.uncertainty_assessment || null,
        isMine,
      };
    });

    return NextResponse.json({
      buildings,
      floors,
      rooms,
      complaints: sanitizedComplaints,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Campus Health API Error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
