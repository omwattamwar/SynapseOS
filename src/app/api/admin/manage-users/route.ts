import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { getServerActor, isActorSuperAdmin } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ManageAction =
  | "PROMOTE_ADMIN"
  | "PROMOTE_SUPER"
  | "DEMOTE_USER"
  | "DEACTIVATE"
  | "ACTIVATE";

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isActorSuperAdmin(actor)) {
      return NextResponse.json(
        { error: "Forbidden: Super Admin privileges required." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      targetUid?: string;
      action?: ManageAction;
    };
    const targetUid = (body?.targetUid || "").trim();
    const action = body?.action;

    if (!targetUid || !action) {
      return NextResponse.json(
        { error: "targetUid and action are required." },
        { status: 400 }
      );
    }

    if (
      targetUid === actor.uid &&
      (action === "DEACTIVATE" || action === "DEMOTE_USER")
    ) {
      return NextResponse.json(
        { error: "You cannot deactivate or demote your own Super Admin account." },
        { status: 400 }
      );
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Firebase Admin SDK is not configured on the server for user management.",
        },
        { status: 503 }
      );
    }

    const targetRef = adminDb.collection("profiles").doc(targetUid);
    const targetSnap = await targetRef.get();
    if (!targetSnap.exists) {
      return NextResponse.json(
        { error: "Target user profile not found." },
        { status: 404 }
      );
    }

    if (action === "PROMOTE_ADMIN") {
      await targetRef.update({
        accountType: "staff",
        staffRole: "admin",
        role: "admin",
      });
    } else if (action === "PROMOTE_SUPER") {
      await targetRef.update({
        accountType: "staff",
        staffRole: "super_admin",
        role: "super_admin",
      });
    } else if (action === "DEMOTE_USER") {
      await targetRef.update({
        accountType: "user",
        userType: "faculty",
        staffRole: null,
        role: "faculty",
      });
    } else if (action === "DEACTIVATE") {
      await targetRef.update({ disabled: true });
      if (adminAuth) {
        await adminAuth.updateUser(targetUid, { disabled: true }).catch(() => {});
        await adminAuth.revokeRefreshTokens(targetUid).catch(() => {});
      }
    } else if (action === "ACTIVATE") {
      await targetRef.update({ disabled: false });
      if (adminAuth) {
        await adminAuth.updateUser(targetUid, { disabled: false }).catch(() => {});
      }
    } else {
      return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    }

    return NextResponse.json({ ok: true, targetUid, action });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Manage Users API Error:", msg);
    return NextResponse.json(
      { error: "Failed to update user account." },
      { status: 500 }
    );
  }
}
