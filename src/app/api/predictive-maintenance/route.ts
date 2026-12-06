import { NextResponse } from 'next/server';
import { requireAdminDb } from '@/lib/firebase-admin';
import { getServerActor, isActorStaff } from '@/lib/server-auth';
import { predictRoomFailures } from '@/lib/predictive-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RoomDoc {
  id: string;
  roomNumber?: string;
  name?: string;
  buildingName?: string;
}

export async function GET(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor || !isActorStaff(actor)) {
      return NextResponse.json({ error: 'Forbidden: Staff access required' }, { status: actor ? 403 : 401 });
    }

    const adminDb = requireAdminDb();
    const roomsSnap = await adminDb.collection('rooms').get();
    const rooms: RoomDoc[] = roomsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RoomDoc, 'id'>),
    }));

    // Limit to 50 for performance
    const topRooms = rooms.slice(0, 50);
    const results = [];

    for (const room of topRooms) {
      const { riskScore, reasons } = await predictRoomFailures(room.id);
      if (riskScore > 60) {
        results.push({
          roomId: room.id,
          roomNumber: room.roomNumber || room.name || room.id,
          buildingName: room.buildingName || 'Unknown Building',
          riskScore,
          reasons
        });
      }
    }

    results.sort((a, b) => b.riskScore - a.riskScore);

    return NextResponse.json({ rooms: results.slice(0, 5) });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Failed to compute predictive maintenance';
    console.error('Predictive Maintenance API Error:', message);
    const status = message.includes('Admin SDK is not configured') ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

