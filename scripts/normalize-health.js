const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex > 0) {
      const key = trimmed.slice(0, eqIndex).trim();
      const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) process.env[key] = val;
    }
  });
}

function initAdminFirestore() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'synapseos-2cc86';
  if (!getApps().length) {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      initializeApp({ credential: cert(parsed), projectId: parsed.project_id || projectId });
    } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
        projectId,
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIRESTORE_EMULATOR_HOST) {
      initializeApp({
        credential: process.env.GOOGLE_APPLICATION_CREDENTIALS ? applicationDefault() : undefined,
        projectId,
      });
    } else {
      throw new Error(
        'Missing Firebase Admin credentials. Set FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY, or GOOGLE_APPLICATION_CREDENTIALS in .env.local.'
      );
    }
  }
  return getFirestore();
}

async function normalize() {
  console.log('Fetching all rooms to normalize health_score to 100...');
  try {
    const db = initAdminFirestore();
    const rSnap = await db.collection('rooms').get();
    let updatedCount = 0;

    for (const d of rSnap.docs) {
      const currentHealth = d.data().health_score;
      if (currentHealth !== 100) {
        await db.collection('rooms').doc(d.id).update({ health_score: 100 });
        updatedCount++;
      }
    }

    console.log(`Successfully normalized ${updatedCount} rooms to health_score = 100.`);
    console.log(`Total rooms checked: ${rSnap.size}`);
    process.exit(0);
  } catch (err) {
    console.error('Error normalizing rooms:', err.message || err);
    process.exit(1);
  }
}

normalize();
