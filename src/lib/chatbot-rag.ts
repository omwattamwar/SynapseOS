import { db } from "@/lib/firebase";
import { collection, getDocs, limit, query } from "firebase/firestore";

export async function fetchContextForQuery(userQuery: string): Promise<string> {
  const q = userQuery.toLowerCase();
  const contextParts: string[] = [];

  try {
    // 1. Always fetch recent complaints to build current live stats
    const compSnap = await getDocs(query(collection(db, 'complaints'), limit(100)));
    const compData = compSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));

    const total = compData.length;
    const openCount = compData.filter(c => c.status === 'open').length;
    const assignedCount = compData.filter(c => c.status === 'assigned').length;
    const inProgressCount = compData.filter(c => c.status === 'in_progress').length;
    const resolvedCount = compData.filter(c => c.status === 'resolved' || c.status === 'verified').length;
    const escalatedCount = compData.filter(c => c.status === 'escalated').length;

    const categoryBreakdown: Record<string, number> = {};
    const buildingBreakdown: Record<string, number> = {};
    const slaValues: number[] = [];

    compData.forEach(c => {
      const cat = c.category || 'General';
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + 1;

      const bldg = c.building || c.building_id || 'Unknown';
      buildingBreakdown[bldg] = (buildingBreakdown[bldg] || 0) + 1;

      const sla = c.sla_predicted_days ?? c.predicted_days ?? (c.sla_hours ? c.sla_hours / 24 : null);
      if (sla && !isNaN(sla)) {
        slaValues.push(Number(sla));
      }
    });

    const avgSlaDays = slaValues.length > 0 
      ? (slaValues.reduce((a, b) => a + b, 0) / slaValues.length).toFixed(1)
      : 'Not recorded';

    const systemSummary = {
      total_complaints: total,
      open_complaints: openCount,
      assigned_complaints: assignedCount,
      in_progress_complaints: inProgressCount,
      resolved_complaints: resolvedCount,
      escalated_complaints: escalatedCount,
      average_predicted_sla_days: avgSlaDays,
      category_distribution: categoryBreakdown,
      building_distribution: buildingBreakdown
    };

    contextParts.push("LIVE_SYSTEM_SUMMARY: " + JSON.stringify(systemSummary, null, 2));

    // Sample complaints for query detail
    const sampleComplaints = compData.slice(0, 25).map(c => ({
      id: c.id,
      category: c.category,
      status: c.status,
      severity: c.ai_severity || c.severity,
      location: c.location || `${c.building || ''} ${c.room || ''}`.trim(),
      created_at: c.created_at,
      sla_days: c.sla_predicted_days ?? c.predicted_days
    }));
    contextParts.push("RECENT_COMPLAINTS_SAMPLE: " + JSON.stringify(sampleComplaints));

    // 2. Fetch Buildings & Rooms if relevant or if query is general
    if (q.includes("room") || q.includes("building") || q.includes("health") || q.includes("campus") || q.includes("twin") || q.includes("where") || q.includes("most") || q.includes("worst")) {
      const [bSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'buildings'), limit(25))),
        getDocs(query(collection(db, 'rooms'), limit(50)))
      ]);

      const bData = bSnap.docs.map(d => ({
        id: d.id,
        name: d.data().name,
        healthScore: d.data().health_score ?? d.data().healthScore ?? 100
      }));
      contextParts.push("CAMPUS_BUILDINGS: " + JSON.stringify(bData));

      const rData = rSnap.docs.map(d => ({
        id: d.id,
        roomNumber: d.data().name || d.data().roomNumber || d.data().room_number,
        buildingId: d.data().building_id || d.data().buildingName,
        healthScore: d.data().health_score ?? d.data().healthScore ?? 100
      }));
      contextParts.push("CAMPUS_ROOMS: " + JSON.stringify(rData.slice(0, 30)));
    }

    // 3. Fetch Technicians if relevant
    if (q.includes("technician") || q.includes("staff") || q.includes("maintenance") || q.includes("workload") || q.includes("assigned") || q.includes("who")) {
      const pSnap = await getDocs(query(collection(db, 'profiles'), limit(50)));
      const pData = pSnap.docs
        .map(d => ({ id: d.id, ...d.data() as any }))
        .filter(d => d.staffRole === 'maintenance' || d.role?.toLowerCase() === 'maintenance' || d.accountType === 'staff')
        .map(d => ({
          id: d.id,
          fullName: d.full_name || d.name,
          email: d.email,
          department: d.department || d.raw_user_meta_data?.department || 'General',
          staffRole: d.staffRole || d.role,
          availability: d.availability_status || 'available',
          currentWorkload: d.currentWorkload || 0
        }));
      contextParts.push("MAINTENANCE_STAFF: " + JSON.stringify(pData));
    }
  } catch (e: any) {
    console.error("RAG Context Error:", e.message);
  }

  return contextParts.join("\n\n");
}
