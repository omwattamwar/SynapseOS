import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, getDocs } from 'firebase/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const complaintsSnap = await getDocs(collection(db, 'complaints'));
    const buildingsSnap = await getDocs(collection(db, 'buildings'));
    const roomsSnap = await getDocs(collection(db, 'rooms'));

    const complaints = complaintsSnap.docs.map(d => d.data());
    
    const buildingMap: Record<string, string> = {};
    buildingsSnap.docs.forEach(b => buildingMap[b.id] = b.data().name);

    let resolvedCount = 0;
    let totalResolutionTimeMs = 0;
    let timedResolvedCount = 0;
    const complaintsByBuildingRaw: Record<string, number> = {};
    const categoriesRaw: Record<string, number> = {};

    complaints.forEach(c => {
      // Resolution rate & time
      if (c.status === 'resolved' || c.status === 'verified') {
        resolvedCount++;
        
        // Calculate resolution time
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

      // Building counts
      const bName = buildingMap[c.building_id] || 'Unknown Building';
      complaintsByBuildingRaw[bName] = (complaintsByBuildingRaw[bName] || 0) + 1;

      // Categories
      const cat = c.category || 'Other';
      categoriesRaw[cat] = (categoriesRaw[cat] || 0) + 1;
    });

    const totalComplaints = complaints.length;
    const resolutionRate = totalComplaints > 0 ? Math.round((resolvedCount / totalComplaints) * 100) : 0;
    const avgResolutionHours = timedResolvedCount > 0 
      ? Number((totalResolutionTimeMs / timedResolvedCount / (1000 * 60 * 60)).toFixed(1)) 
      : 0;

    // Campus Health Score avg from rooms
    let totalRoomHealth = 0;
    let roomCount = 0;
    roomsSnap.docs.forEach(r => {
      const h = r.data().health_score;
      if (h !== undefined) {
        totalRoomHealth += h;
        roomCount++;
      }
    });
    const campusHealthScore = roomCount > 0 ? Math.round(totalRoomHealth / roomCount) : 100;

    // Format top lists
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
      topCategories
    });
  } catch (error: any) {
    console.error("Public Stats API Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

