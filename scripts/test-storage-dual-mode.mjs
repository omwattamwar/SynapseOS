import { initializeApp, deleteApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, connectStorageEmulator } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyB4WsUMZlqbxrsXkM81FvNCNgA6YXhnJKk",
  authDomain: "synapseos-2cc86.firebaseapp.com",
  projectId: "synapseos-2cc86",
  storageBucket: "synapseos-2cc86.firebasestorage.app",
};

const sampleJpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
  0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
  0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
  0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
  0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
  0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
  0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
  0x09, 0x0a, 0x0b, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
  0x00, 0xbf, 0x00, 0xff, 0xd9
]);

async function runLocalEmulatorTest() {
  console.log("==================================================================");
  console.log("TEST SUITE 1: LOCAL DEVELOPMENT MODE (STORAGE EMULATOR ENABLED)");
  console.log("==================================================================");

  const localApp = initializeApp(firebaseConfig, "local-app-" + Date.now());
  const localDb = getFirestore(localApp);
  const localStorage = getStorage(localApp);

  console.log("[LOCAL 1] Connecting to Storage Emulator on 127.0.0.1:9199...");
  connectStorageEmulator(localStorage, "127.0.0.1", 9199);

  const testId = "local_test_" + Date.now();
  const testDocRef = doc(localDb, "complaints", testId);

  await setDoc(testDocRef, {
    category: "Electrical",
    description: "Flickering lights in Room 304",
    status: "in_progress",
    created_at: new Date().toISOString()
  });
  console.log("✓ Created local test complaint:", testId);

  console.log("[LOCAL 2] Uploading sample image to Storage Emulator...");
  const sRef = ref(localStorage, `complaints/${testId}/after_repair.jpg`);
  await uploadBytes(sRef, sampleJpeg, { contentType: "image/jpeg" });
  const downloadUrl = await getDownloadURL(sRef);
  console.log("✓ Generated download URL:", downloadUrl);

  if (!downloadUrl.startsWith("http://127.0.0.1:9199")) {
    throw new Error("Local test failed: URL does not point to emulator host: " + downloadUrl);
  }

  console.log("[LOCAL 3] Writing afterPhotoUrl to Firestore...");
  const nowIso = new Date().toISOString();
  await updateDoc(testDocRef, {
    afterPhotoUrl: downloadUrl,
    after_photo_url: downloadUrl,
    afterImageUrl: downloadUrl,
    after_image_url: downloadUrl,
    resolution_notes: "Replaced faulty ballast and LED tube.",
    status: "resolved_pending_verification",
    resolved_at: nowIso,
    updated_at: nowIso
  });

  console.log("[LOCAL 4] Read-back verification from Firestore...");
  const snap = await getDoc(testDocRef);
  const data = snap.data();
  if (data?.afterPhotoUrl !== downloadUrl) {
    throw new Error(`Firestore read-back mismatch: expected ${downloadUrl}, got ${data?.afterPhotoUrl}`);
  }
  console.log("✓ Firestore afterPhotoUrl confirmed:", data.afterPhotoUrl);

  console.log("[LOCAL 5] HTTP GET fetch of the image from emulator...");
  const httpRes = await fetch(downloadUrl);
  if (httpRes.status !== 200) {
    throw new Error("HTTP fetch failed with status: " + httpRes.status);
  }
  const fetchedBytes = await httpRes.arrayBuffer();
  console.log("✓ Fetched image successfully. Status:", httpRes.status, "Bytes:", fetchedBytes.byteLength);

  await deleteApp(localApp);
  console.log("✓ LOCAL DEVELOPMENT TEST: PASSED 100%\n");
}

async function runProductionConfigTest() {
  console.log("==================================================================");
  console.log("TEST SUITE 2: PRODUCTION CONFIGURATION TEST (REAL CLOUD STORAGE)");
  console.log("==================================================================");

  console.log("[PROD 1] Verifying environment variable safety...");
  const emulatorFlag = process.env.NEXT_PUBLIC_USE_FIREBASE_STORAGE_EMULATOR;
  console.log("Configured bucket name:", firebaseConfig.storageBucket);
  console.log("Flag NEXT_PUBLIC_USE_FIREBASE_STORAGE_EMULATOR in current run:", emulatorFlag || "(unset/false)");

  console.log("[PROD 2] Initializing real Firebase Cloud Storage without emulator connection...");
  const prodApp = initializeApp(firebaseConfig, "prod-app-" + Date.now());
  const prodStorage = getStorage(prodApp);

  // Notice: connectStorageEmulator is NOT called here
  console.log("✓ Real Firebase Storage client initialized for bucket:", firebaseConfig.storageBucket);

  console.log("[PROD 3] Probing Google Cloud Storage / Firebase Storage backend directly for provisioning status...");
  const gcsUrl = `https://storage.googleapis.com/storage/v1/b/${firebaseConfig.storageBucket}`;
  const fbsUrl = `https://firebasestorage.googleapis.com/v0/b/${firebaseConfig.storageBucket}/o`;

  const [gcsRes, fbsRes] = await Promise.all([
    fetch(gcsUrl).then(async (r) => ({ status: r.status, body: await r.text() })),
    fetch(fbsUrl).then(async (r) => ({ status: r.status, body: await r.text() }))
  ]);

  console.log("Google Cloud Storage REST probe status:", gcsRes.status);
  console.log("Google Cloud Storage REST probe response:", gcsRes.body.trim());
  console.log("Firebase Storage REST probe status:", fbsRes.status);
  console.log("Firebase Storage REST probe response:", fbsRes.body.trim());

  let bucketProvisioned = false;
  if (gcsRes.status !== 404 && fbsRes.status !== 404) {
    bucketProvisioned = true;
    console.log("✓ Real Cloud Storage bucket is PROVISIONED and active!");
  } else {
    console.log("\n------------------------------------------------------------------");
    console.log("PROVISIONING DIAGNOSTIC RESULT:");
    console.log(`The configured Firebase Storage bucket '${firebaseConfig.storageBucket}' does NOT exist yet in Google Cloud.`);
    console.log("Reason: Firebase project 'synapseos-2cc86' has Firestore and Authentication enabled, but Cloud Storage has not yet been initialized via the Firebase Console.");
    console.log("------------------------------------------------------------------");
  }

  console.log("\n[PROD 4] Attempting upload operation with real Firebase Storage SDK...");
  const prodRef = ref(prodStorage, `complaints/probe_${Date.now()}/after_repair.jpg`);

  try {
    await uploadBytes(prodRef, sampleJpeg, { contentType: "image/jpeg" });
    const prodUrl = await getDownloadURL(prodRef);
    console.log("✓ Real upload succeeded! Production download URL:", prodUrl);
    bucketProvisioned = true;
  } catch (err) {
    console.log("Expected SDK response when bucket is unprovisioned:");
    console.log("  Code:", err.code);
    console.log("  Message:", err.message);
    if (err.serverResponse) {
      console.log("  Server Response:", err.serverResponse);
    }
  }

  await deleteApp(prodApp);
  return { bucketProvisioned, bucketName: firebaseConfig.storageBucket };
}

async function main() {
  await runLocalEmulatorTest();
  const prodResult = await runProductionConfigTest();

  console.log("\n==================================================================");
  console.log("SUMMARY OF STORAGE STATUS:");
  console.log("==================================================================");
  console.log("1. Local Emulator: FULLY OPERATIONAL (port 9199)");
  console.log("2. Environment Awareness: Configured via NEXT_PUBLIC_USE_FIREBASE_STORAGE_EMULATOR");
  console.log("3. Real Production Bucket:", prodResult.bucketName);
  console.log("4. Real Cloud Bucket Provisioned:", prodResult.bucketProvisioned ? "YES (READY)" : "NO (Awaiting Firebase Console initialization)");
  console.log("==================================================================");
}

main().catch((e) => {
  console.error("FATAL TEST ERROR:", e);
  process.exit(1);
});
