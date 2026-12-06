const fs = require('fs');
const path = require('path');
const { initializeApp, cert, applicationDefault, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

// Load environment variables from .env.local if present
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

const buildings = [
  { id: 'b1', name: 'Main Academic Building' },
  { id: 'b2', name: 'Instrumentation Engineering Building' },
  { id: 'b3', name: 'Library & Administration Block' },
  { id: 'b4', name: 'Amenities & Student Center' },
];

const floors = [
  { id: 'b1_fG', building_id: 'b1', name: 'Ground Floor' },
  { id: 'b1_f1', building_id: 'b1', name: '1st Floor' },
  { id: 'b1_f2', building_id: 'b1', name: '2nd Floor' },
  { id: 'b1_f3', building_id: 'b1', name: '3rd Floor' },
  { id: 'b2_fG', building_id: 'b2', name: 'Ground Floor' },
  { id: 'b2_f1', building_id: 'b2', name: '1st Floor' },
  { id: 'b2_f2', building_id: 'b2', name: '2nd Floor' },
  { id: 'b3_fG', building_id: 'b3', name: 'Ground Floor' },
  { id: 'b3_f1', building_id: 'b3', name: '1st Floor' },
  { id: 'b3_f2', building_id: 'b3', name: '2nd Floor' },
  { id: 'b4_fG', building_id: 'b4', name: 'Ground Floor' },
  { id: 'b4_f1', building_id: 'b4', name: '1st Floor' },
];

const roomsData = [
  { b: 'b1', f: 'b1_fG', names: ['Room 001', 'Room 002', 'Admin Office', "Dean's Office"] },
  { b: 'b1', f: 'b1_f1', names: ['Room 101', 'Room 102', 'Lab 103', 'Room 104', 'Faculty Room 1'] },
  { b: 'b1', f: 'b1_f2', names: ['Room 201', 'Room 202', 'Lab 203', 'Room 204', 'Seminar Hall'] },
  { b: 'b1', f: 'b1_f3', names: ['Room 301', 'Room 302', 'Room 303', 'Lab 304'] },
  { b: 'b2', f: 'b2_fG', names: ['Workshop 1', 'Workshop 2', 'Store Room'] },
  { b: 'b2', f: 'b2_f1', names: ['Lab 1101', 'Lab 1102', 'Room 1103', 'Room 1104', 'Faculty Room 2'] },
  { b: 'b2', f: 'b2_f2', names: ['Lab 1201', 'Lab 1202', 'Lab 1203', 'Server Room'] },
  { b: 'b3', f: 'b3_fG', names: ['Reading Hall 1', 'Librarian Cabin', 'Book Section A'] },
  { b: 'b3', f: 'b3_f1', names: ['Reading Hall 2', 'Reference Section', 'Digital Library'] },
  { b: 'b3', f: 'b3_f2', names: ['Conference Room A', 'Conference Room B', 'Board Room'] },
  { b: 'b4', f: 'b4_fG', names: ['Main Canteen', 'Cafe', 'Gymnasium', 'Indoor Games'] },
  { b: 'b4', f: 'b4_f1', names: ['Student Council Room', 'Auditorium', 'Music Room'] },
];

const rooms = [];
let roomIndex = 1;
roomsData.forEach((block) => {
  block.names.forEach((name) => {
    rooms.push({
      id: `r${roomIndex++}`,
      name,
      floor_id: block.f,
      building_id: block.b,
      health_score: Math.floor(Math.random() * 20) + 80,
      status: 'healthy',
    });
  });
});

async function seed() {
  console.log('Starting Firebase Admin seeding...');
  try {
    const db = initAdminFirestore();
    for (const b of buildings) {
      await db.collection('buildings').doc(b.id).set({ name: b.name }, { merge: true });
      console.log(`Added/updated building: ${b.name}`);
    }

    for (const f of floors) {
      await db.collection('floors').doc(f.id).set({ name: f.name, building_id: f.building_id }, { merge: true });
      console.log(`Added/updated floor: ${f.name} (Bldg: ${f.building_id})`);
    }

    for (const r of rooms) {
      await db.collection('rooms').doc(r.id).set(
        {
          name: r.name,
          floor_id: r.floor_id,
          building_id: r.building_id,
          health_score: r.health_score,
          status: r.status,
        },
        { merge: true }
      );
      console.log(`Added/updated room: ${r.name}`);
    }

    console.log(`\nSuccessfully seeded ${buildings.length} buildings, ${floors.length} floors, and ${rooms.length} rooms!`);
    process.exit(0);
  } catch (err) {
    console.error('Error seeding Firestore:', err.message || err);
    process.exit(1);
  }
}

seed();
