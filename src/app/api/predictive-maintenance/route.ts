import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { predictRoomFailures } from '@/lib/predictive-maintenance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const roomsSnap = await getDocs(collection(db, "rooms"));
    const rooms = roomsSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
    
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
  } catch (e: any) {
    console.error("Predictive Maintenance API Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

