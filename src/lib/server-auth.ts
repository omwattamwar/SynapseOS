import { cookies } from "next/headers";
import { getAdminDb, verifyFirebaseIdToken } from "@/lib/firebase-admin";
import {
  normalizeProfileRole,
  SESSION_COOKIE_NAME,
  type StaffRole,
  type SynapseSession,
} from "@/lib/session";

export interface AuthenticatedActor {
  uid: string;
  email: string;
  full_name: string;
  accountType: "user" | "staff";
  staffRole: StaffRole | null;
  userType: "student" | "faculty" | null;
  role: string;
  disabled: boolean;
}

/**
 * Reads and verifies the caller's session from either:
 *  1) Authorization: Bearer <Firebase ID Token> header (when Request is passed), or
 *  2) Signed `synapseos-session` HttpOnly cookie.
 *
 * When Firebase Admin SDK is configured, re-fetches `profiles/{uid}` from Firestore
 * so disabled accounts and demoted/changed roles take effect immediately.
 */
export async function getServerActor(
  req?: Request
): Promise<AuthenticatedActor | null> {
  let uid: string | null = null;
  let cookieSession: SynapseSession | null = null;

  if (req) {
    const authHeader = req.headers.get("authorization") || "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      try {
        const verified = await verifyFirebaseIdToken(token);
        uid = verified.uid;
      } catch {
        return null;
      }
    }
  }

  if (!uid) {
    const rawCookie = cookies().get(SESSION_COOKIE_NAME)?.value;
    const { verifySessionToken } = await import("@/lib/session");
    cookieSession = await verifySessionToken(rawCookie);
    if (!cookieSession) return null;
    uid = cookieSession.uid;
  }

  const adminDb = getAdminDb();
  if (adminDb) {
    const snap = await adminDb.collection("profiles").doc(uid).get();
    if (!snap.exists) return null;

    const data = snap.data() as Record<string, unknown>;
    if (data.disabled === true) {
      return null;
    }

    const normalized = normalizeProfileRole(data);
    return {
      uid,
      email: typeof data.email === "string" ? data.email : cookieSession?.email || "",
      full_name:
        typeof data.full_name === "string"
          ? data.full_name
          : cookieSession?.full_name || "User",
      accountType: normalized.accountType,
      staffRole: normalized.staffRole,
      userType: normalized.userType,
      role: normalized.role,
      disabled: false,
    };
  }

  if (!cookieSession) {
    return null;
  }

  return {
    uid: cookieSession.uid,
    email: cookieSession.email,
    full_name: cookieSession.full_name,
    accountType: cookieSession.accountType,
    staffRole: cookieSession.staffRole,
    userType: cookieSession.userType,
    role: cookieSession.role,
    disabled: false,
  };
}

export function isActorAdmin(actor: AuthenticatedActor | null): boolean {
  if (!actor || actor.disabled) return false;
  return (
    actor.accountType === "staff" &&
    (actor.staffRole === "admin" || actor.staffRole === "super_admin")
  );
}

export function isActorSuperAdmin(actor: AuthenticatedActor | null): boolean {
  if (!actor || actor.disabled) return false;
  return actor.accountType === "staff" && actor.staffRole === "super_admin";
}

export function isActorMaintenance(actor: AuthenticatedActor | null): boolean {
  if (!actor || actor.disabled) return false;
  return actor.accountType === "staff" && actor.staffRole === "maintenance";
}

export function isActorStaff(actor: AuthenticatedActor | null): boolean {
  return isActorAdmin(actor) || isActorMaintenance(actor);
}
