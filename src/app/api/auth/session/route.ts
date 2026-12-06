import { NextResponse } from "next/server";
import { getAdminDb, verifyFirebaseIdToken } from "@/lib/firebase-admin";
import { getFirestoreDocWithToken } from "@/lib/firestore-rest";
import { getServerActor } from "@/lib/server-auth";
import {
  normalizeProfileRole,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
} from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const actor = await getServerActor(req);
  if (!actor) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, user: actor });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { idToken?: string };
    const idToken = body?.idToken;
    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json(
        { error: "Missing Firebase ID token." },
        { status: 400 }
      );
    }

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken);
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired Firebase authentication token." },
        { status: 401 }
      );
    }
    const uid = verified.uid;

    let profile: Record<string, unknown> | null = null;
    const adminDb = getAdminDb();

    if (adminDb) {
      const snap = await adminDb.collection("profiles").doc(uid).get();
      profile = snap.exists ? (snap.data() as Record<string, unknown>) : null;
    } else {
      profile = await getFirestoreDocWithToken("profiles", uid, idToken);
    }

    if (!profile) {
      return NextResponse.json(
        {
          code: "PROFILE_NOT_FOUND",
          error:
            "Account profile not found. Your registration may be incomplete — please complete Sign Up with this email and password or contact an administrator.",
        },
        { status: 404 }
      );
    }

    if (profile.disabled === true) {
      return NextResponse.json(
        {
          code: "ACCOUNT_DISABLED",
          error:
            "Your account has been deactivated. Please contact an administrator.",
        },
        { status: 403 }
      );
    }

    const normalized = normalizeProfileRole(profile);
    const email =
      typeof profile.email === "string" ? profile.email : verified.email || "";
    const fullName =
      typeof profile.full_name === "string"
        ? profile.full_name
        : verified.name || "User";

    const signedCookie = await signSessionToken({
      uid,
      accountType: normalized.accountType,
      staffRole: normalized.staffRole,
      userType: normalized.userType,
      role: normalized.role,
      email,
      full_name: fullName,
    });

    const destination =
      normalized.accountType === "staff" ? "/staff/dashboard" : "/dashboard";

    const response = NextResponse.json({
      ok: true,
      destination,
      user: {
        uid,
        accountType: normalized.accountType,
        staffRole: normalized.staffRole,
        userType: normalized.userType,
        role: normalized.role,
        email,
        full_name: fullName,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, signedCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Session creation error:", message);

    if (message === "permission-denied") {
      return NextResponse.json(
        {
          code: "PERMISSION_DENIED",
          error:
            "Authentication succeeded, but loading your profile failed due to Firestore permissions (permission-denied).",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { error: "Invalid or expired authentication token." },
      { status: 401 }
    );
  }
}
