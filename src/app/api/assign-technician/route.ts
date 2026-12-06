import { NextResponse } from "next/server";
import { requireAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorAdmin } from "@/lib/server-auth";
import { scoreTechnician } from "@/lib/assign-technician";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isActorAdmin(actor)) {
      return NextResponse.json(
        { error: "Forbidden: Administrator privileges required." },
        { status: 403 }
      );
    }

    const { complaintId } = (await req.json()) as { complaintId?: string };
    if (!complaintId) {
      return NextResponse.json(
        { error: "complaintId is required" },
        { status: 400 }
      );
    }

    const adminDb = requireAdminDb();
    const complaintSnap = await adminDb
      .collection("complaints")
      .doc(complaintId)
      .get();
    if (!complaintSnap.exists) {
      return NextResponse.json(
        { error: "Complaint not found" },
        { status: 404 }
      );
    }
    const complaint = {
      id: complaintSnap.id,
      ...(complaintSnap.data() as Record<string, unknown>),
    };

    const [profilesSnap, activeComplaintsSnap] = await Promise.all([
      adminDb.collection("profiles").get(),
      adminDb
        .collection("complaints")
        .where("status", "in", ["open", "assigned", "in_progress", "escalated"])
        .get(),
    ]);

    const techs: Array<{ id: string } & Record<string, unknown>> = profilesSnap.docs
      .map((d): { id: string } & Record<string, unknown> => ({
        id: d.id,
        ...(d.data() as Record<string, unknown>),
      }))
      .filter(
        (t) =>
          (t.staffRole === "maintenance" ||
            (typeof t.role === "string" &&
              t.role.toLowerCase() === "maintenance")) &&
          t.disabled !== true
      );

    const workloadMap: Record<string, number> = {};
    activeComplaintsSnap.docs.forEach((d) => {
      const c = d.data();
      const assigned = c.assigned_to || c.assignedToUid;
      if (typeof assigned === "string" && assigned) {
        workloadMap[assigned] = (workloadMap[assigned] || 0) + 1;
      }
    });

    const recommendations = techs.map((tech) => {
      const currentWorkload = workloadMap[tech.id] || 0;
      const techWithLoad = { ...tech, currentWorkload };
      const score = scoreTechnician(techWithLoad, complaint);

      const reasons: string[] = [];
      if (score >= 40) reasons.push("Strong skill/department match.");
      else if (score >= 20) reasons.push("General skills suitable for task.");

      if (currentWorkload === 0) reasons.push("Currently has 0 open jobs.");
      else if (currentWorkload <= 2)
        reasons.push(`Low current workload (${currentWorkload} jobs).`);
      else reasons.push(`High workload (${currentWorkload} jobs).`);

      const availability =
        tech.availability_status === "available" ||
        tech.availability_status === true
          ? "available"
          : "busy";
      if (availability === "available") reasons.push("Currently available.");
      else reasons.push("Currently marked as busy.");

      const perf =
        typeof tech.performance_score === "number" ? tech.performance_score : 80;
      reasons.push(`Performance score: ${perf}/100.`);

      return {
        techId: tech.id,
        fullName: String(tech.full_name || "Technician"),
        department: String(tech.department || "General Maintenance"),
        score: Math.round(score),
        reasons,
      };
    });

    recommendations.sort((a, b) => b.score - a.score);

    return NextResponse.json({
      recommendations: recommendations.slice(0, 5),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Assign Technician API Error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
