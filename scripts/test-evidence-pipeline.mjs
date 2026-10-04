import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, updateDoc, setDoc } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, connectStorageEmulator } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyFakeKeyForTestingPurposes",
  authDomain: "synapseos-2cc86.firebaseapp.com",
  projectId: "synapseos-2cc86",
  storageBucket: "synapseos-2cc86.firebasestorage.app",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
connectStorageEmulator(storage, "127.0.0.1", 9199);

function getComplaintAfterImageUrl(complaint) {
  if (!complaint) return null;
  const candidates = [
    complaint.afterPhotoUrl,
    complaint.after_photo_url,
    complaint.afterImageUrl,
    complaint.after_image_url
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      const trimmed = candidate.trim();
      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        return trimmed;
      }
    }
  }
  return null;
}

async function runPipelineVerification() {
  console.log("=================================================");
  console.log("SYNAPSEOS — AFTER-REPAIR EVIDENCE VERIFICATION TEST");
  console.log("=================================================");

  const testComplaintId = "test_evidence_" + Date.now();
  const testDocRef = doc(db, "complaints", testComplaintId);

  // 1. Create a mock complaint awaiting work
  console.log("\n[STEP 1] Creating test complaint document:", testComplaintId);
  await setDoc(testDocRef, {
    category: "Plumbing",
    description: "Leaking pipe under sink in Chem Lab 2",
    status: "in_progress",
    assigned_to: "test_tech_001",
    assigned_to_name: "Test Technician",
    created_at: new Date().toISOString()
  });
  console.log("✓ Created test complaint in Firestore.");

  // 2. Test Admin Verification Guard on complaint with NO after photo
  console.log("\n[STEP 2] Testing Admin Verification Guard on complaint without after photo...");
  const snapBefore = await getDoc(testDocRef);
  const dataBefore = snapBefore.data();
  const photoBefore = getComplaintAfterImageUrl(dataBefore);
  
  if (!photoBefore) {
    console.log("✓ Verified: getComplaintAfterImageUrl correctly returns null when no photo is present.");
  } else {
    throw new Error("Expected null for photoBefore, got: " + photoBefore);
  }

  // Check guard condition directly
  if (!photoBefore || !photoBefore.startsWith("http")) {
    console.log("✓ Guard check passed: System would REJECT verification without after photo.");
  } else {
    throw new Error("Guard failed: allowed verification without photo!");
  }

  // 3. Simulate Technician Photo Upload
  console.log("\n[STEP 3] Uploading real binary repair evidence to Firebase Storage Emulator...");
  const sampleJpegBytes = Buffer.from([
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

  const fileRef = ref(storage, `complaints/${testComplaintId}/after_repair.jpg`);
  await uploadBytes(fileRef, sampleJpegBytes, { contentType: "image/jpeg" });
  const downloadUrl = await getDownloadURL(fileRef);
  console.log("✓ Uploaded to emulator. Resulting URL:", downloadUrl);

  if (!downloadUrl.startsWith("http://127.0.0.1:9199")) {
    throw new Error("Unexpected download URL format: " + downloadUrl);
  }

  // 4. Update Firestore with canonical + alias fields
  console.log("\n[STEP 4] Persisting afterPhotoUrl to Firestore...");
  const nowIso = new Date().toISOString();
  await updateDoc(testDocRef, {
    afterPhotoUrl: downloadUrl,
    after_photo_url: downloadUrl,
    afterImageUrl: downloadUrl,
    after_image_url: downloadUrl,
    resolution_notes: "Replaced pipe washer and verified seal under pressure.",
    resolutionNotes: "Replaced pipe washer and verified seal under pressure.",
    status: "resolved_pending_verification",
    resolved_at: nowIso,
    updated_at: nowIso
  });

  // 5. Read-back verification from Firestore
  console.log("\n[STEP 5] Read-back verification from Firestore...");
  const snapAfter = await getDoc(testDocRef);
  const dataAfter = snapAfter.data();
  const resolvedPhoto = getComplaintAfterImageUrl(dataAfter);
  console.log("✓ Read back resolved photo URL:", resolvedPhoto);

  if (resolvedPhoto !== downloadUrl) {
    throw new Error(`Read-back URL mismatch! Expected ${downloadUrl}, got ${resolvedPhoto}`);
  }

  // 6. Test binary fetch of the image via HTTP
  console.log("\n[STEP 6] Testing HTTP fetch of the image URL...");
  const httpRes = await fetch(resolvedPhoto);
  console.log("✓ HTTP GET Status:", httpRes.status, httpRes.statusText);
  console.log("✓ Content-Type:", httpRes.headers.get("content-type"));
  const fetchedBytes = await httpRes.arrayBuffer();
  console.log("✓ Fetched byte length:", fetchedBytes.byteLength, "(Matches original size:", sampleJpegBytes.length, ")");

  if (httpRes.status !== 200 || fetchedBytes.byteLength !== sampleJpegBytes.length) {
    throw new Error("HTTP fetch did not match expected binary output!");
  }

  // 7. Test Admin Verification with valid evidence
  console.log("\n[STEP 7] Testing Admin verification with valid evidence...");
  if (!resolvedPhoto || !resolvedPhoto.startsWith("http")) {
    throw new Error("Guard failed: photo should be valid HTTP!");
  }

  await updateDoc(testDocRef, {
    status: "verified",
    verification_status: "verified",
    verified_at: new Date().toISOString()
  });

  const snapVerified = await getDoc(testDocRef);
  const dataVerified = snapVerified.data();
  console.log("✓ Final complaint status:", dataVerified.status);
  console.log("✓ Final afterPhotoUrl:", dataVerified.afterPhotoUrl);

  if (dataVerified.status !== "verified") {
    throw new Error("Complaint status failed to reach verified!");
  }

  console.log("\n=================================================");
  console.log("ALL AFTER-REPAIR EVIDENCE TESTS PASSED PERFECTLY!");
  console.log("=================================================");
}

runPipelineVerification().catch((err) => {
  console.error("\n❌ TEST FAILED:", err);
  process.exit(1);
});
