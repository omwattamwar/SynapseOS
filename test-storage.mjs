
import { initializeApp } from 'firebase/app';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
});
const storage = getStorage(app);
async function test() {
  const fileRef = ref(storage, 'test/test.txt');
  const buffer = new Uint8Array([116, 101, 115, 116]);
  try {
    const snap = await uploadBytes(fileRef, buffer);
    const url = await getDownloadURL(snap.ref);
    console.log('URL:', url);
  } catch(e) { console.error(e); }
}
test();
