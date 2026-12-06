import { requireAdminDb } from "@/lib/firebase-admin";

export async function fetchContextForQuery(userQuery: string): Promise<string> {
  const q = userQuery.toLowerCase();
  const contextParts: string[] = [];

  try {
    const adminDb = requireAdminDb();
    const compSnap = await adminDb.collection("complaints").limit(100).get();
    const compData: Array<{ id: string } & Record<string, unknown>> = compSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));

    const total = compData.length;
    const openCount = compData.filter(
      (c) => c.status === "open" || c.status === "submitted"
    ).length;
    const assignedCount = compData.filter(
      (c) => c.status === "assigned"
    ).length;
    const inProgressCount = compData.filter(
      (c) => c.status === "in_progress"
    ).length;
    const resolvedCount = compData.filter(
      (c) =>
        c.status === "resolved" ||
        c.status === "verified" ||
        c.status === "resolved_pending_verification"
    ).length;
    const escalatedCount = compData.filter(
      (c) => c.status === "escalated"
    ).length;

    const categoryBreakdown: Record<string, number> = {};
    const buildingBreakdown: Record<string, number> = {};
    const slaValues: number[] = [];

    compData.forEach((c) => {
      const cat = typeof c.category === "string" ? c.category : "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + 1;

      const bldg =
        typeof c.building === "string"
          ? c.building
          : typeof c.building_id === "string"
          ? c.building_id
          : "Unknown";
      buildingBreakdown[bldg] = (buildingBreakdown[bldg] || 0) + 1;

      const sla =
        typeof c.sla_predicted_days === "number"
          ? c.sla_predicted_days
          : typeof c.predicted_days === "number"
          ? c.predicted_days
          : typeof c.sla_hours === "number"
          ? c.sla_hours / 24
          : null;
      if (sla !== null && !isNaN(sla)) {
        slaValues.push(Number(sla));
      }
    });

    const avgSlaDays =
      slaValues.length > 0
        ? (slaValues.reduce((a, b) => a + b, 0) / slaValues.length).toFixed(1)
        : "Not recorded";

    const systemSummary = {
      total_complaints: total,
      open_complaints: openCount,
      assigned_complaints: assignedCount,
      in_progress_complaints: inProgressCount,
      resolved_complaints: resolvedCount,
      escalated_complaints: escalatedCount,
      average_predicted_sla_days: avgSlaDays,
      category_distribution: categoryBreakdown,
      building_distribution: buildingBreakdown,
    };

    contextParts.push(
      "LIVE_SYSTEM_SUMMARY: " + JSON.stringify(systemSummary, null, 2)
    );

    const sampleComplaints = compData.slice(0, 25).map((c) => ({
      id: c.id,
      category: c.category,
      status: c.status,
      severity: c.ai_severity || c.severity,
      location:
        c.location || `${c.building || ""} ${c.room || ""}`.trim(),
      created_at: c.created_at,
      sla_days: c.sla_predicted_days ?? c.predicted_days,
    }));
    contextParts.push(
      "RECENT_COMPLAINTS_SAMPLE: " + JSON.stringify(sampleComplaints)
    );

    if (
      q.includes("room") ||
      q.includes("building") ||
      q.includes("health") ||
      q.includes("campus") ||
      q.includes("twin") ||
      q.includes("where") ||
      q.includes("most") ||
      q.includes("worst")
    ) {
      const [bSnap, rSnap] = await Promise.all([
        adminDb.collection("buildings").limit(25).get(),
        adminDb.collection("rooms").limit(50).get(),
      ]);

      const bData = bSnap.docs.map((d) => ({
        id: d.id,
        name: d.data().name,
        healthScore: d.data().health_score ?? d.data().healthScore ?? 100,
      }));
      contextParts.push("CAMPUS_BUILDINGS: " + JSON.stringify(bData));

      const rData = rSnap.docs.map((d) => ({
        id: d.id,
        roomNumber:
          d.data().name || d.data().roomNumber || d.data().room_number,
        buildingId: d.data().building_id || d.data().buildingName,
        healthScore: d.data().health_score ?? d.data().healthScore ?? 100,
      }));
      contextParts.push("CAMPUS_ROOMS: " + JSON.stringify(rData.slice(0, 30)));
    }

    if (
      q.includes("technician") ||
      q.includes("staff") ||
      q.includes("maintenance") ||
      q.includes("workload") ||
      q.includes("assigned") ||
      q.includes("who")
    ) {
      const pSnap = await adminDb.collection("profiles").limit(50).get();
      const profileDocs: Array<{ id: string } & Record<string, unknown>> = pSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Record<string, unknown>),
      }));
      const pData = profileDocs
        .filter(
          (d) =>
            d.staffRole === "maintenance" ||
            (typeof d.role === "string" &&
              d.role.toLowerCase() === "maintenance") ||
            d.accountType === "staff"
        )
        .map((d) => ({
          id: d.id,
          fullName: d.full_name || d.name,
          email: d.email,
          department: d.department || "General",
          staffRole: d.staffRole || d.role,
          availability: d.availability_status || "available",
          currentWorkload: d.currentWorkload || 0,
        }));
      contextParts.push("MAINTENANCE_STAFF: " + JSON.stringify(pData));
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("RAG Context Error:", msg);
  }

  return contextParts.join("\n\n");
}
