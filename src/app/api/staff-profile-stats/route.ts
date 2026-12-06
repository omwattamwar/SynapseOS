import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import {
  getServerActor,
  isActorAdmin,
  isActorStaff,
  isActorSuperAdmin,
} from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await getServerActor(request);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isActorStaff(actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const uid = searchParams.get("uid") || actor.uid;
    const role = searchParams.get("role") || actor.staffRole || actor.role;

    if (!uid || !role) {
      return NextResponse.json(
        { error: "Missing uid or role" },
        { status: 400 }
      );
    }

    if (uid !== actor.uid && !isActorAdmin(actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (role === "admin" && !isActorAdmin(actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (role === "super_admin" && !isActorSuperAdmin(actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json({ stats: [] });
    }

    const complaintsRef = adminDb.collection("complaints");
    const stats: { label: string; value: string | number }[] = [];

    if (role === "maintenance") {
      const snaps = await complaintsRef.where("assigned_to", "==", uid).get();
      const docs = snaps.docs.map((d) => d.data());

      const today = new Date().toDateString();
      const assignedToday = docs.filter(
        (c) => c.created_at && new Date(c.created_at).toDateString() === today
      ).length;

      const completed = docs.filter(
        (c) => c.status === "resolved" || c.status === "verified"
      );

      let totalTime = 0;
      let timeCount = 0;
      let onTimeCount = 0;

      completed.forEach((c) => {
        if (c.created_at && c.updated_at) {
          const start = new Date(c.created_at).getTime();
          const end = new Date(c.updated_at).getTime();
          if (end > start) {
            totalTime += end - start;
            timeCount++;
          }
        }
        if (c.sla_deadline && c.updated_at) {
          if (
            new Date(c.updated_at).getTime() <=
            new Date(c.sla_deadline).getTime()
          ) {
            onTimeCount++;
          }
        }
      });

      const avgRes =
        timeCount > 0 ? (totalTime / timeCount / (1000 * 60 * 60)).toFixed(1) : "—";
      const onTimeRate =
        completed.length > 0
          ? Math.round((onTimeCount / completed.length) * 100) + "%"
          : "—";

      stats.push(
        { label: "Assigned Today", value: assignedToday || "—" },
        { label: "Completed Total", value: completed.length || "—" },
        {
          label: "Avg Resolution Time",
          value: avgRes !== "—" ? `${avgRes}h` : "—",
        },
        { label: "On-Time Rate", value: onTimeRate }
      );
    } else if (role === "admin") {
      const snaps = await complaintsRef.get();
      const docs = snaps.docs.map((d) => d.data());

      const managed = docs.filter(
        (c) => c.status !== "open" && c.status !== "submitted"
      ).length;
      const escalations = docs.filter((c) => c.status === "escalated").length;

      let totalTime = 0;
      let timeCount = 0;
      docs.forEach((c) => {
        if (c.created_at && c.updated_at && c.assigned_to) {
          const start = new Date(c.created_at).getTime();
          const end = new Date(c.updated_at).getTime();
          if (end > start) {
            totalTime += end - start;
            timeCount++;
          }
        }
      });
      const avgRes =
        timeCount > 0 ? (totalTime / timeCount / (1000 * 60 * 60)).toFixed(1) : "—";

      const depts = new Set(
        docs
          .filter(
            (c) =>
              c.status !== "resolved" &&
              c.status !== "verified" &&
              c.department
          )
          .map((c) => c.department)
      );

      stats.push(
        { label: "Complaints Managed", value: managed || "—" },
        { label: "Active Escalations", value: escalations || "—" },
        {
          label: "Avg Response Time",
          value: avgRes !== "—" ? `${avgRes}h` : "—",
        },
        { label: "Departments", value: depts.size || "—" }
      );
    } else if (role === "super_admin") {
      const [cSnaps, pSnaps, rSnaps] = await Promise.all([
        complaintsRef.get(),
        adminDb
          .collection("profiles")
          .where("accountType", "==", "staff")
          .get(),
        adminDb.collection("rooms").get(),
      ]);

      const cDocs = cSnaps.docs.map((d) => d.data());
      const total = cDocs.length;
      const resolved = cDocs.filter(
        (c) => c.status === "resolved" || c.status === "verified"
      ).length;
      const resRate =
        total > 0 ? Math.round((resolved / total) * 100) + "%" : "—";

      const activeStaff = pSnaps.size;

      let roomHealthTotal = 0;
      let roomHealthCount = 0;
      rSnaps.docs.forEach((r) => {
        const h = r.data().health_score;
        if (typeof h === "number") {
          roomHealthTotal += h;
          roomHealthCount++;
        }
      });
      const campusHealth =
        roomHealthCount > 0
          ? Math.round(roomHealthTotal / roomHealthCount) + "%"
          : "—";

      stats.push(
        { label: "Total Complaints", value: total || "—" },
        { label: "Resolution Rate", value: resRate },
        { label: "Active Staff", value: activeStaff || "—" },
        { label: "Campus Health", value: campusHealth }
      );
    }

    return NextResponse.json({ stats });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Staff Stats API Error:", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
