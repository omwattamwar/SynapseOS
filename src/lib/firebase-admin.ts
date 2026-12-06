import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import crypto from "crypto";
import fs from "fs";

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  "synapseos-2cc86";

let adminAppInstance: App | null = null;
let adminInitChecked = false;
let adminInitError: string | null = null;

function parseServiceAccountFromEnv(): Record<string, string> | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson && rawJson.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, string>;
      if (parsed.private_key) {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      }
      return parsed;
    } catch (err) {
      adminInitError =
        "Invalid FIREBASE_SERVICE_ACCOUNT_JSON format: " +
        (err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (clientEmail && privateKey) {
    return {
      project_id: PROJECT_ID,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credPath && fs.existsSync(credPath)) {
    try {
      const content = fs.readFileSync(credPath, "utf8");
      const parsed = JSON.parse(content) as Record<string, string>;
      if (parsed.private_key) {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      }
      return parsed;
    } catch (err) {
      adminInitError =
        "Failed to read GOOGLE_APPLICATION_CREDENTIALS file: " +
        (err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  return null;
}

export function getAdminApp(): App | null {
  if (adminAppInstance) return adminAppInstance;

  const existing = getApps().find((a) => a.name === "synapseos-admin");
  if (existing) {
    adminAppInstance = existing;
    return adminAppInstance;
  }

  if (adminInitChecked && !adminAppInstance) {
    return null;
  }
  adminInitChecked = true;

  const serviceAccount = parseServiceAccountFromEnv();
  if (!serviceAccount) {
    if (!adminInitError) {
      adminInitError =
        "Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY in .env.local.";
    }
    return null;
  }

  try {
    adminAppInstance = initializeApp(
      {
        credential: cert(serviceAccount as Parameters<typeof cert>[0]),
        projectId: serviceAccount.project_id || PROJECT_ID,
        storageBucket:
          process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
          `${PROJECT_ID}.firebasestorage.app`,
      },
      "synapseos-admin"
    );
    adminInitError = null;
    return adminAppInstance;
  } catch (err) {
    adminInitError =
      "Failed to initialize Firebase Admin SDK: " +
      (err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function isAdminConfigured(): boolean {
  return getAdminApp() !== null;
}

export function getAdminInitError(): string | null {
  getAdminApp();
  return adminInitError;
}

export function getAdminAuth(): Auth | null {
  const app = getAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getAdminApp();
  return app ? getFirestore(app) : null;
}

export function requireAdminDb(): Firestore {
  const db = getAdminDb();
  if (!db) {
    throw new Error(
      getAdminInitError() ||
        "Firebase Admin Firestore is not configured on this server."
    );
  }
  return db;
}

// ---------------------------------------------------------------------------
// Stateless RS256 Firebase ID Token Verifier (works with or without Admin SA)
// ---------------------------------------------------------------------------
interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}
let certCache: CertCache | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { cache: "no-store" }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certificates (${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  return Buffer.from(padded, "base64");
}

export interface VerifiedIdToken {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedIdToken> {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Missing Firebase ID token.");
  }

  // Prefer official Firebase Admin Auth verifier when configured
  const adminAuth = getAdminAuth();
  if (adminAuth) {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
      name: typeof decoded.name === "string" ? decoded.name : undefined,
    };
  }

  // Fallback: cryptographically verify RS256 Firebase ID token against Google x509 certs
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8")) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid ID token header.");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error("Firebase ID token has expired.");
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error("Invalid ID token issued-at timestamp.");
  }
  if (payload.aud !== PROJECT_ID) {
    throw new Error("Firebase ID token audience mismatch.");
  }
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) {
    throw new Error("Firebase ID token issuer mismatch.");
  }
  if (!payload.sub || typeof payload.sub !== "string" || payload.sub.length > 128) {
    throw new Error("Invalid Firebase ID token subject.");
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error("Unable to find matching Google signing certificate.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(sigB64);
  const valid = verifier.verify(certPem, signature);
  if (!valid) {
    throw new Error("Invalid Firebase ID token signature.");
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified,
    name: payload.name,
  };
}
