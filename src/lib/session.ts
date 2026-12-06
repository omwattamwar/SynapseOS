export const SESSION_COOKIE_NAME = "synapseos-session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type AccountType = "user" | "staff";
export type StaffRole = "maintenance" | "admin" | "super_admin";
export type UserType = "student" | "faculty";

export interface SynapseSession {
  uid: string;
  accountType: AccountType;
  staffRole: StaffRole | null;
  userType: UserType | null;
  role: string;
  email: string;
  full_name: string;
  iat: number;
  exp: number;
}

let warnedMissingSecret = false;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET || process.env.AUTH_SECRET;
  if (configured && configured.length >= 16) {
    return configured;
  }

  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      "[SynapseOS Security] SESSION_SECRET is missing or shorter than 16 characters. Using ephemeral/dev fallback; set SESSION_SECRET in .env.local for production."
    );
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "synapseos-2cc86";
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "local-dev-key";
  return `synapseos-dev-hmac-${projectId}-${apiKey}`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getSessionSecret());
  return globalThis.crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(
  payload: Omit<SynapseSession, "iat" | "exp">
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: SynapseSession = {
    ...payload,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(fullPayload));
  const payloadB64 = toBase64Url(payloadBytes);
  const key = await importHmacKey();
  const sigBuf = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SynapseSession | null> {
  if (!token || typeof token !== "string") return null;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);
    const valid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson) as Partial<SynapseSession>;
    const nowSec = Math.floor(Date.now() / 1000);

    if (!parsed.uid || typeof parsed.uid !== "string") return null;
    if (!parsed.exp || typeof parsed.exp !== "number" || parsed.exp <= nowSec) {
      return null;
    }

    return parsed as SynapseSession;
  } catch {
    return null;
  }
}

export function normalizeProfileRole(profile: Record<string, unknown>): {
  accountType: AccountType;
  staffRole: StaffRole | null;
  userType: UserType | null;
  role: string;
} {
  const rawStaff = typeof profile.staffRole === "string" ? profile.staffRole.toLowerCase().trim().replace(/\s+/g, "_") : "";
  const rawUser = typeof profile.userType === "string" ? profile.userType.toLowerCase().trim() : "";
  const rawLegacy = typeof profile.role === "string" ? profile.role.toLowerCase().trim().replace(/\s+/g, "_") : "";
  const rawAccount = typeof profile.accountType === "string" ? profile.accountType.toLowerCase().trim() : "";

  if (rawStaff === "super_admin" || rawLegacy === "super_admin") {
    return {
      accountType: "staff",
      staffRole: "super_admin",
      userType: null,
      role: "super_admin",
    };
  }
  if (rawStaff === "admin" || rawLegacy === "admin") {
    return {
      accountType: "staff",
      staffRole: "admin",
      userType: null,
      role: "admin",
    };
  }
  if (rawStaff === "maintenance" || rawLegacy === "maintenance" || rawAccount === "staff") {
    return {
      accountType: "staff",
      staffRole: "maintenance",
      userType: null,
      role: "maintenance",
    };
  }
  if (rawUser === "faculty" || rawLegacy === "faculty") {
    return {
      accountType: "user",
      staffRole: null,
      userType: "faculty",
      role: "faculty",
    };
  }

  return {
    accountType: "user",
    staffRole: null,
    userType: "student",
    role: "student",
  };
}
