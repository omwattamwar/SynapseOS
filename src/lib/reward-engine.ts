"use server";

import { FieldValue } from "firebase-admin/firestore";
import { requireAdminDb } from "@/lib/firebase-admin";

export async function awardPoints(
  userId: string,
  complaintId: string,
  action: "submit" | "resolve" | "verify"
): Promise<{ awarded: number; skipped?: boolean }> {
  if (!userId || !complaintId) {
    return { awarded: 0, skipped: true };
  }

  const adminDb = requireAdminDb();
  const txDocId = `${complaintId}_${action}`;
  const txRef = adminDb.collection("transactions").doc(txDocId);
  const userRef = adminDb.collection("profiles").doc(userId);
  const compRef = adminDb.collection("complaints").doc(complaintId);

  return adminDb.runTransaction(async (tx) => {
    const [existingTx, userSnap, compSnap] = await Promise.all([
      tx.get(txRef),
      tx.get(userRef),
      tx.get(compRef),
    ]);

    // Idempotent guard: prevent duplicate rewards for the same complaint+action
    if (existingTx.exists) {
      return { awarded: 0, skipped: true };
    }

    if (!userSnap.exists) {
      return { awarded: 0, skipped: true };
    }

    const userData = userSnap.data() as Record<string, unknown>;
    const trustScore =
      typeof userData.trustScore === "number" ? userData.trustScore : 70;
    const currentCoins =
      typeof userData.campusCoins === "number" ? userData.campusCoins : 0;

    let multiplier = 1.0;
    if (trustScore <= 40) multiplier = 0.0;
    else if (trustScore <= 70) multiplier = 0.5;

    let base = 0;
    if (action === "submit") base = 10;
    else if (action === "resolve") base = 20;
    else if (action === "verify") base = 5;

    const points = Math.round(base * multiplier);

    const profileUpdates: Record<string, unknown> = {};
    if (points > 0) {
      profileUpdates.campusCoins = currentCoins + points;
    }
    if (action === "submit") {
      profileUpdates.reportsSubmitted = FieldValue.increment(1);
    }
    if (action === "resolve") {
      profileUpdates.reportsResolved = FieldValue.increment(1);
    }

    if (Object.keys(profileUpdates).length > 0) {
      tx.update(userRef, profileUpdates);
    }

    if (points > 0) {
      tx.set(txRef, {
        userId,
        complaintId,
        amount: points,
        type: "earn",
        action,
        reason: `Reward for ${action}`,
        date: FieldValue.serverTimestamp(),
      });

      if (compSnap.exists) {
        const compData = compSnap.data() as Record<string, unknown>;
        const currentAwarded =
          typeof compData.pointsAwarded === "number"
            ? compData.pointsAwarded
            : 0;
        const nextAwarded = currentAwarded + points;
        tx.update(compRef, {
          pointsAwarded: nextAwarded,
          points_awarded: nextAwarded,
        });
      }
    }

    return { awarded: points };
  });
}

export async function deductPointsAndTrust(
  userId: string,
  complaintId: string
): Promise<{ deducted: number; skipped?: boolean }> {
  if (!userId || !complaintId) {
    return { deducted: 0, skipped: true };
  }

  const adminDb = requireAdminDb();
  const txDocId = `${complaintId}_spam_penalty`;
  const txRef = adminDb.collection("transactions").doc(txDocId);
  const userRef = adminDb.collection("profiles").doc(userId);
  const compRef = adminDb.collection("complaints").doc(complaintId);

  return adminDb.runTransaction(async (tx) => {
    const [existingTx, userSnap, compSnap] = await Promise.all([
      tx.get(txRef),
      tx.get(userRef),
      tx.get(compRef),
    ]);

    if (existingTx.exists || !userSnap.exists) {
      return { deducted: 0, skipped: true };
    }

    const userData = userSnap.data() as Record<string, unknown>;
    const compData = compSnap.exists
      ? (compSnap.data() as Record<string, unknown>)
      : {};

    const pointsToDeduct =
      typeof compData.pointsAwarded === "number" && compData.pointsAwarded > 0
        ? compData.pointsAwarded
        : 20;

    if (compSnap.exists) {
      tx.update(compRef, {
        isSpam: true,
        is_spam: true,
        pointsAwarded: 0,
        points_awarded: 0,
      });
    }

    const currentCoins =
      typeof userData.campusCoins === "number" ? userData.campusCoins : 0;
    const newCoins = Math.max(0, currentCoins - pointsToDeduct);
    const currentTrust =
      typeof userData.trustScore === "number" ? userData.trustScore : 70;
    const newTrust = Math.max(0, currentTrust - 30);

    tx.update(userRef, {
      campusCoins: newCoins,
      trustScore: newTrust,
      spamFlags: FieldValue.increment(1),
    });

    if (pointsToDeduct > 0) {
      tx.set(txRef, {
        userId,
        complaintId,
        amount: -pointsToDeduct,
        type: "penalty",
        reason: "Spam flag deduction",
        date: FieldValue.serverTimestamp(),
      });
    }

    return { deducted: pointsToDeduct };
  });
}
