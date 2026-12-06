import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorStaff } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DecisionComplaintInput {
  id?: string;
  category?: string;
  ai_severity?: string;
  severity?: string;
  sla_deadline?: string;
  state_reconciliation?: { state?: string };
  room_health_score?: number;
  uncertainty_assessment?: { status?: string };
}

function computeDeterministicDecision(complaint: DecisionComplaintInput) {
  const severityStr = (complaint.ai_severity || complaint.severity || "MEDIUM").toUpperCase();
  const severityMap: Record<string, number> = { CRITICAL: 40, HIGH: 30, MEDIUM: 20, LOW: 10 };
  const severityScore = severityMap[severityStr] ?? 20;

  let slaScore = 0;
  let slaStatus = "unknown";
  if (complaint.sla_deadline) {
    const remainingMs = new Date(complaint.sla_deadline).getTime() - Date.now();
    const remainingHrs = remainingMs / (1000 * 60 * 60);
    if (remainingHrs <= 0) {
      slaScore = 25;
      slaStatus = "overdue";
    } else if (remainingHrs <= 2) {
      slaScore = 20;
      slaStatus = "critical";
    } else if (remainingHrs <= 6) {
      slaScore = 15;
      slaStatus = "urgent";
    } else if (remainingHrs <= 24) {
      slaScore = 10;
      slaStatus = "approaching";
    } else if (remainingHrs <= 48) {
      slaScore = 5;
      slaStatus = "moderate";
    } else {
      slaStatus = "on_track";
    }
  }

  const state = complaint.state_reconciliation?.state || "INSUFFICIENT_CONTEXT";
  const stateMap: Record<string, number> = {
    RECURRING_ISSUE: 20,
    REOPENED_ISSUE: 15,
    POSSIBLE_DUPLICATE: -10,
  };
  const stateScore = stateMap[state] ?? 0;

  const roomScore = typeof complaint.room_health_score === "number" && complaint.room_health_score < 50 ? 15 : 0;
  const rawScore = severityScore + slaScore + stateScore + roomScore;
  const finalScore = Math.max(0, Math.min(100, rawScore));

  let tier = "ROUTINE";
  if (finalScore >= 80) tier = "URGENT";
  else if (finalScore >= 60) tier = "HIGH";
  else if (finalScore >= 40) tier = "STANDARD";

  const drivingFactors: string[] = [`Reported severity: ${severityStr} (+${severityScore})`];
  if (slaScore > 0) drivingFactors.push(`SLA ${slaStatus} (+${slaScore})`);
  if (stateScore !== 0) drivingFactors.push(`State ${state} (${stateScore >= 0 ? "+" : ""}${stateScore})`);
  if (roomScore > 0) drivingFactors.push(`Degraded room condition (+${roomScore})`);

  const guidance: string[] = [];
  const cat = (complaint.category || "").toLowerCase();
  if (cat.includes("electr") || cat.includes("light")) {
    guidance.push("Ensure electrical isolation before inspection. Check circuit breaker and wiring condition.");
  } else if (cat.includes("pipe") || cat.includes("leak")) {
    guidance.push("Inspect plumbing connections and joints. Check for water damage to surrounding surfaces.");
  } else if (cat.includes("fan") || cat.includes("ac")) {
    guidance.push("Inspect mechanical components, filters, and power connections.");
  } else {
    guidance.push("Verify reported damage on-site and capture a clear after-repair photograph.");
  }

  return {
    priority: {
      score: finalScore,
      tier,
      raw_score: rawScore,
      components: {
        severity: severityScore,
        sla_urgency: slaScore,
        state_modifier: stateScore,
        room_condition: roomScore,
      },
    },
    driving_factors: drivingFactors,
    evidence_assessment: {
      status: complaint.uncertainty_assessment?.status || "UNKNOWN",
      description: "Computed using deterministic maintenance decision rules.",
    },
    sla_status: slaStatus,
    guidance,
    human_review_required: true,
    notice: "Recommendation — human review required. This is a decision-support tool, not an autonomous action system.",
    source: "deterministic-fallback",
  };
}

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor || !isActorStaff(actor)) {
      return NextResponse.json({ error: "Forbidden: Staff access required" }, { status: actor ? 403 : 401 });
    }

    const body = (await req.json()) as {
      complaintId?: string;
      complaint?: DecisionComplaintInput;
    };

    let complaintData: DecisionComplaintInput | null = body?.complaint || null;

    if (!complaintData && body?.complaintId) {
      const adminDb = getAdminDb();
      if (adminDb) {
        const snap = await adminDb.collection("complaints").doc(body.complaintId).get();
        if (snap.exists) {
          complaintData = { id: snap.id, ...(snap.data() as Record<string, unknown>) };
        }
      }
    }

    if (!complaintData) {
      return NextResponse.json({ error: "complaint or complaintId is required" }, { status: 400 });
    }

    const FLASK_URL = process.env.FLASK_API_URL || "http://127.0.0.1:5001";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
      const mlRes = await fetch(`${FLASK_URL}/support-maintenance-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(complaintData),
        signal: controller.signal,
      });
      if (mlRes.ok) {
        const result = await mlRes.json();
        return NextResponse.json({ ...result, source: "ml-backend" });
      }
    } catch {
      // Fallback to deterministic engine if ML service is offline
    } finally {
      clearTimeout(timer);
    }

    return NextResponse.json(computeDeterministicDecision(complaintData));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to compute maintenance decision support";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
