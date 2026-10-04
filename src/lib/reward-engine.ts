"use server"

import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, collection, addDoc, serverTimestamp, increment } from "firebase/firestore";

export async function awardPoints(userId: string, complaintId: string, action: 'submit' | 'resolve' | 'verify'): Promise<void> {
  const userRef = doc(db, 'profiles', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) return;
  const user = userSnap.data();

  const trustScore = user.trustScore ?? 70;
  let multiplier = 1.0;
  if (trustScore <= 40) multiplier = 0.0;
  else if (trustScore <= 70) multiplier = 0.5;

  let base = 0;
  if (action === 'submit') base = 10;
  else if (action === 'resolve') base = 20;
  else if (action === 'verify') base = 5;

  const points = Math.round(base * multiplier);

  const updates: any = {};
  if (points > 0) updates.campusCoins = (user.campusCoins || 0) + points;
  if (action === 'submit') updates.reportsSubmitted = increment(1);
  if (action === 'resolve') updates.reportsResolved = increment(1);
  
  if (Object.keys(updates).length > 0) {
    await updateDoc(userRef, updates);
  }

  if (points > 0) {
    await addDoc(collection(db, 'transactions'), {
      userId,
      complaintId,
      amount: points,
      type: 'earn',
      reason: `Reward for ${action}`,
      date: serverTimestamp()
    });
  }

  if (complaintId) {
    const compRef = doc(db, 'complaints', complaintId);
    const compSnap = await getDoc(compRef);
    if (compSnap.exists()) {
      const currentPoints = compSnap.data().pointsAwarded || 0;
      await updateDoc(compRef, { pointsAwarded: currentPoints + points });
    }
  }
}

export async function deductPointsAndTrust(userId: string, complaintId: string): Promise<void> {
  const userRef = doc(db, 'profiles', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) return;
  const user = userSnap.data();
  
  const compRef = doc(db, 'complaints', complaintId);
  const compSnap = await getDoc(compRef);
  let pointsToDeduct = 20;
  if (compSnap.exists()) {
    pointsToDeduct = compSnap.data().pointsAwarded || 20;
    await updateDoc(compRef, { isSpam: true, pointsAwarded: 0 });
  }

  const currentCoins = user.campusCoins || 0;
  const newCoins = Math.max(0, currentCoins - pointsToDeduct);
  const currentTrust = user.trustScore ?? 70;
  const newTrust = Math.max(0, currentTrust - 30);

  await updateDoc(userRef, {
    campusCoins: newCoins,
    trustScore: newTrust,
    spamFlags: increment(1)
  });

  if (pointsToDeduct > 0) {
    await addDoc(collection(db, 'transactions'), {
      userId,
      complaintId,
      amount: -pointsToDeduct,
      type: 'penalty',
      reason: 'Spam flag deduction',
      date: serverTimestamp()
    });
  }
}
