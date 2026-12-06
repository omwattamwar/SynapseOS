import { getStorage } from "firebase-admin/storage";
import { getAdminApp } from "@/lib/firebase-admin";
import crypto from "crypto";

const BUCKET_NAME =
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
  "synapseos-2cc86.firebasestorage.app";

/**
 * Uploads an image buffer to Firebase Cloud Storage via Admin SDK, or to the
 * configured Firebase Storage Emulator when NEXT_PUBLIC_USE_FIREBASE_STORAGE_EMULATOR === "true".
 * Does NOT silently fall back between production and emulator modes.
 */
export async function uploadEvidenceBuffer(params: {
  storagePath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<string> {
  const { storagePath, buffer, contentType } = params;
  const useEmulator =
    process.env.NEXT_PUBLIC_USE_FIREBASE_STORAGE_EMULATOR === "true";

  if (useEmulator) {
    const host =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST || "127.0.0.1";
    const port =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_PORT || "9199";
    const encodedPath = encodeURIComponent(storagePath);
    const uploadUrl = `http://${host}:${port}/v0/b/${BUCKET_NAME}/o?uploadType=media&name=${encodedPath}`;

    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": contentType || "image/jpeg" },
      body: new Uint8Array(buffer),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Storage emulator upload failed (${res.status}): ${errText}`
      );
    }

    const meta = (await res.json()) as { downloadTokens?: string };
    const tokenParam = meta.downloadTokens
      ? `&token=${encodeURIComponent(meta.downloadTokens)}`
      : "";
    return `http://${host}:${port}/v0/b/${BUCKET_NAME}/o/${encodedPath}?alt=media${tokenParam}`;
  }

  const adminApp = getAdminApp();
  if (!adminApp) {
    throw new Error(
      "Firebase Admin SDK is not configured for server-side Storage upload. Upload from an authenticated browser session or configure Admin credentials."
    );
  }

  const bucket = getStorage(adminApp).bucket(BUCKET_NAME);
  const file = bucket.file(storagePath);
  const downloadToken = crypto.randomUUID();

  await file.save(buffer, {
    metadata: {
      contentType: contentType || "image/jpeg",
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
    resumable: false,
  });

  const encodedPath = encodeURIComponent(storagePath);
  return `https://firebasestorage.googleapis.com/v0/b/${BUCKET_NAME}/o/${encodedPath}?alt=media&token=${downloadToken}`;
}
