import { NextResponse } from 'next/server';
import { detectAnomalies } from '@/lib/anomaly-detector';
import { getServerActor, isActorStaff } from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor || !isActorStaff(actor)) {
      return NextResponse.json({ error: 'Forbidden: Staff access required' }, { status: actor ? 403 : 401 });
    }

    const anomalies = await detectAnomalies();
    return NextResponse.json({ anomalies });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to detect anomalies';
    console.error('Detect Anomalies API Error:', message);
    const status = message.includes('Admin SDK is not configured') ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

