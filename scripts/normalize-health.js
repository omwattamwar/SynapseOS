const fs = require('fs');
const path = require('path');
const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs, updateDoc, doc } = require('firebase/firestore');

// Load environment variables manually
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

async function normalize() {
  console.log("Fetching all rooms to normalize health_score to 100...");
  
  try {
    const rSnap = await getDocs(collection(db, "rooms"));
    let updatedCount = 0;
    
    for (const d of rSnap.docs) {
      const currentHealth = d.data().health_score;
      if (currentHealth !== 100) {
        await updateDoc(doc(db, "rooms", d.id), { health_score: 100 });
        updatedCount++;
      }
    }
    
    console.log(`Successfully normalized ${updatedCount} rooms to health_score = 100.`);
    console.log(`Total rooms checked: ${rSnap.size}`);
    process.exit(0);
  } catch (err) {
    console.error("Error normalizing rooms:", err);
    process.exit(1);
  }
}

normalize();
