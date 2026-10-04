const fs = require('fs');
const path = require('path');
const { initializeApp } = require('firebase/app');
const { getFirestore, doc, setDoc } = require('firebase/firestore');

// Load environment variables manually if dotenv is not available
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) {
      process.env[match[1].trim()] = match[2].trim();
    }
  });
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const buildings = [
  { id: "b1", name: "Main Academic Building" },
  { id: "b2", name: "Instrumentation Engineering Building" },
  { id: "b3", name: "Library & Administration Block" },
  { id: "b4", name: "Amenities & Student Center" }
];

const floors = [
  // b1: 4 floors
  { id: "b1_fG", building_id: "b1", name: "Ground Floor" },
  { id: "b1_f1", building_id: "b1", name: "1st Floor" },
  { id: "b1_f2", building_id: "b1", name: "2nd Floor" },
  { id: "b1_f3", building_id: "b1", name: "3rd Floor" },
  
  // b2: 3 floors
  { id: "b2_fG", building_id: "b2", name: "Ground Floor" },
  { id: "b2_f1", building_id: "b2", name: "1st Floor" },
  { id: "b2_f2", building_id: "b2", name: "2nd Floor" },
  
  // b3: 3 floors
  { id: "b3_fG", building_id: "b3", name: "Ground Floor" },
  { id: "b3_f1", building_id: "b3", name: "1st Floor" },
  { id: "b3_f2", building_id: "b3", name: "2nd Floor" },
  
  // b4: 2 floors
  { id: "b4_fG", building_id: "b4", name: "Ground Floor" },
  { id: "b4_f1", building_id: "b4", name: "1st Floor" }
];

const roomsData = [
  // B1 Rooms
  { b: "b1", f: "b1_fG", names: ["Room 001", "Room 002", "Admin Office", "Dean's Office"] },
  { b: "b1", f: "b1_f1", names: ["Room 101", "Room 102", "Lab 103", "Room 104", "Faculty Room 1"] },
  { b: "b1", f: "b1_f2", names: ["Room 201", "Room 202", "Lab 203", "Room 204", "Seminar Hall"] },
  { b: "b1", f: "b1_f3", names: ["Room 301", "Room 302", "Room 303", "Lab 304"] },
  
  // B2 Rooms
  { b: "b2", f: "b2_fG", names: ["Workshop 1", "Workshop 2", "Store Room"] },
  { b: "b2", f: "b2_f1", names: ["Lab 1101", "Lab 1102", "Room 1103", "Room 1104", "Faculty Room 2"] },
  { b: "b2", f: "b2_f2", names: ["Lab 1201", "Lab 1202", "Lab 1203", "Server Room"] },
  
  // B3 Rooms
  { b: "b3", f: "b3_fG", names: ["Reading Hall 1", "Librarian Cabin", "Book Section A"] },
  { b: "b3", f: "b3_f1", names: ["Reading Hall 2", "Reference Section", "Digital Library"] },
  { b: "b3", f: "b3_f2", names: ["Conference Room A", "Conference Room B", "Board Room"] },
  
  // B4 Rooms
  { b: "b4", f: "b4_fG", names: ["Main Canteen", "Cafe", "Gymnasium", "Indoor Games"] },
  { b: "b4", f: "b4_f1", names: ["Student Council Room", "Auditorium", "Music Room"] }
];

const rooms = [];
let roomIndex = 1;
roomsData.forEach(block => {
  block.names.forEach(name => {
    rooms.push({
      id: `r${roomIndex++}`,
      name: name,
      floor_id: block.f,
      building_id: block.b,
      health_score: Math.floor(Math.random() * 20) + 80, // Random health 80-100
      status: "healthy"
    });
  });
});

async function seed() {
  console.log("Starting Firebase seeding...");
  try {
    for (const b of buildings) {
      await setDoc(doc(db, "buildings", b.id), { name: b.name });
      console.log(`Added building: ${b.name}`);
    }
    
    for (const f of floors) {
      await setDoc(doc(db, "floors", f.id), { name: f.name, building_id: f.building_id });
      console.log(`Added floor: ${f.name} (Bldg: ${f.building_id})`);
    }
    
    for (const r of rooms) {
      await setDoc(doc(db, "rooms", r.id), {
        name: r.name,
        floor_id: r.floor_id,
        building_id: r.building_id,
        health_score: r.health_score,
        status: r.status
      });
      console.log(`Added room: ${r.name}`);
    }

    console.log(`\nSuccessfully seeded ${buildings.length} buildings, ${floors.length} floors, and ${rooms.length} rooms!`);
    process.exit(0);
  } catch (err) {
    console.error("Error seeding Firestore:", err);
    process.exit(1);
  }
}

seed();
