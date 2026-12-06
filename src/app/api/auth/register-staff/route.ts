import { NextResponse } from "next/server";
import {
  getAdminInitError,
  getAdminDb,
  verifyFirebaseIdToken,
} from "@/lib/firebase-admin";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  type StaffRole,
} from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      idToken?: string;
      full_name?: string;
      staffRole?: string;
      department?: string;
      phone?: string;
      accessCode?: string;
    };

    const idToken = body.idToken || "";
    const fullName = (body.full_name || "").trim();
    const requestedRole = (body.staffRole || "").trim().toLowerCase();
    const department = (body.department || "").trim();
    const phone = (body.phone || "").trim();
    const accessCode = (body.accessCode || "").trim();

    if (!idToken) {
      return NextResponse.json(
        { error: "Authentication token is required." },
        { status: 401 }
      );
    }

    if (fullName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }

    if (requestedRole !== "maintenance" && requestedRole !== "admin") {
      return NextResponse.json(
        { error: "Please select a valid staff role." },
        { status: 400 }
      );
    }

    if (requestedRole === "maintenance" && !department) {
      return NextResponse.json(
        { error: "Please select your maintenance department." },
        { status: 400 }
      );
    }

    let verified;
    try {
      verified = await verifyFirebaseIdToken(idToken);
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired authentication token." },
        { status: 401 }
      );
    }
    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        {
          code: "ADMIN_SDK_UNCONFIGURED",
          error:
            getAdminInitError() ||
            "Staff registration requires Firebase Admin SDK credentials on the server.",
        },
        { status: 503 }
      );
    }

    const profileRef = adminDb.collection("profiles").doc(verified.uid);
    const existingSnap = await profileRef.get();
    if (existingSnap.exists) {
      return NextResponse.json(
        {
          code: "PROFILE_EXISTS",
          error: "An account profile already exists for this email. Please sign in.",
        },
        { status: 409 }
      );
    }

    let finalStaffRole: StaffRole = "maintenance";

    if (requestedRole === "maintenance") {
      const expectedCodes = [
        process.env.STAFF_MAINTENANCE_CODE,
        process.env.STAFF_ACCESS_CODE,
      ].filter((c): c is string => Boolean(c && c.trim()));

      if (expectedCodes.length === 0) {
        return NextResponse.json(
          {
            error:
              "Staff provisioning code is not configured on the server (STAFF_MAINTENANCE_CODE).",
          },
          { status: 503 }
        );
      }

      if (!accessCode || !expectedCodes.includes(accessCode)) {
        return NextResponse.json(
          {
            code: "INVALID_ACCESS_CODE",
            error: "Invalid Staff Access Code. Please obtain the authorized code from an administrator.",
          },
          { status: 403 }
        );
      }
      finalStaffRole = "maintenance";
    } else {
      const expectedAdminCodes = [
        process.env.STAFF_ADMIN_CODE,
        process.env.ADMIN_ACCESS_CODE,
      ].filter((c): c is string => Boolean(c && c.trim()));
      const bootstrapCode = process.env.SUPER_ADMIN_BOOTSTRAP_CODE?.trim();

      const validAdminCode =
        Boolean(accessCode) && expectedAdminCodes.includes(accessCode);
      const validBootstrapCode =
        Boolean(bootstrapCode) && accessCode === bootstrapCode;

      if (!validAdminCode && !validBootstrapCode) {
        return NextResponse.json(
          {
            code: "INVALID_ACCESS_CODE",
            error:
              "Invalid Administrator Access Code. Privileged accounts require a valid administrator authorization code.",
          },
          { status: 403 }
        );
      }

      // Bootstrap first Super Admin ONLY if no existing super_admin exists yet
      const [superSnap, legacySuperSnap] = await Promise.all([
        adminDb
          .collection("profiles")
          .where("staffRole", "==", "super_admin")
          .limit(1)
          .get(),
        adminDb
          .collection("profiles")
          .where("role", "in", ["super_admin", "super admin"])
          .limit(1)
          .get(),
      ]);

      if (superSnap.empty && legacySuperSnap.empty) {
        finalStaffRole = "super_admin";
      } else if (validBootstrapCode) {
        finalStaffRole = "super_admin";
      } else {
        finalStaffRole = "admin";
      }
    }

    const email = verified.email || "";
    const nowIso = new Date().toISOString();

    const profileData = {
      uid: verified.uid,
      full_name: fullName,
      email,
      accountType: "staff",
      staffRole: finalStaffRole,
      role: finalStaffRole,
      department:
        requestedRole === "maintenance"
          ? department
          : department || "Administration",
      phone,
      availability_status: "available",
      disabled: false,
      created_at: nowIso,
      profile_completion: 75,
    };

    await profileRef.set(profileData);

    const signedCookie = await signSessionToken({
      uid: verified.uid,
      accountType: "staff",
      staffRole: finalStaffRole,
      userType: null,
      role: finalStaffRole,
      email,
      full_name: fullName,
    });

    const response = NextResponse.json({
      ok: true,
      destination: "/staff/dashboard",
      staffRole: finalStaffRole,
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
    console.error("Staff registration error:", message);
    return NextResponse.json(
      { error: "Could not create staff account. Please try again." },
      { status: 500 }
    );
  }
}
