import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import crypto from "crypto";
import { getAdminDb } from "@/lib/firebase-admin";
import { getServerActor } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REWARD_CATALOG = [
  { id: "voucher_50", title: "50 CC Voucher", cost: 50 },
  { id: "voucher_100", title: "100 CC Voucher", cost: 100 },
  { id: "voucher_200", title: "200 CC Voucher", cost: 200 },
  { id: "voucher_300", title: "300 CC Voucher", cost: 300 },
  { id: "voucher_500", title: "500 CC Voucher", cost: 500 },
  { id: "voucher_1000", title: "1000 CC Voucher", cost: 1000 },
] as const;

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as { rewardId?: string };
    const reward = REWARD_CATALOG.find((r) => r.id === body?.rewardId);
    if (!reward) {
      return NextResponse.json(
        { error: "Invalid reward selected." },
        { status: 400 }
      );
    }

    const adminDb = getAdminDb();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Firebase Admin SDK is not configured on the server for atomic reward redemption.",
        },
        { status: 503 }
      );
    }

    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    const userRef = adminDb.collection("profiles").doc(actor.uid);
    const txRef = adminDb.collection("transactions").doc();

    const result = await adminDb.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) {
        throw new Error("PROFILE_NOT_FOUND");
      }

      const data = userSnap.data() as Record<string, unknown>;
      const currentCoins =
        typeof data.campusCoins === "number" ? data.campusCoins : 0;

      if (currentCoins < reward.cost) {
        throw new Error("INSUFFICIENT_COINS");
      }

      const newCoins = currentCoins - reward.cost;
      tx.update(userRef, { campusCoins: newCoins });
      tx.set(txRef, {
        userId: actor.uid,
        rewardId: reward.id,
        amount: -reward.cost,
        type: "spend",
        reason: `Redeemed ${reward.title}`,
        code,
        date: FieldValue.serverTimestamp(),
      });

      return { newCoins, code };
    });

    return NextResponse.json({
      ok: true,
      campusCoins: result.newCoins,
      code: result.code,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "INSUFFICIENT_COINS") {
      return NextResponse.json(
        { error: "Insufficient Campus Coins balance." },
        { status: 400 }
      );
    }
    if (msg === "PROFILE_NOT_FOUND") {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }
    console.error("Reward Redeem API Error:", msg);
    return NextResponse.json(
      { error: "Failed to redeem reward." },
      { status: 500 }
    );
  }
}
