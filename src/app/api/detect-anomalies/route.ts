import { NextResponse } from 'next/server';
import { detectAnomalies } from '@/lib/anomaly-detector';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const anomalies = await detectAnomalies();
    return NextResponse.json({ anomalies });
  } catch (error: any) {
    console.error("Detect Anomalies API Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

