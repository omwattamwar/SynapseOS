import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { fetchContextForQuery } from '@/lib/chatbot-rag';
import { getServerActor, isActorAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor || !isActorAdmin(actor)) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: actor ? 403 : 401 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 503 });
    }

    const body = await req.json();
    const { query } = body;

    if (!query || typeof query !== 'string') {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }

    const context = await fetchContextForQuery(query);
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `You are an admin assistant for SynapseOS, a campus infrastructure management system. Answer the user's question using ONLY the data provided below. If the data does not contain the answer, say 'I don't have enough data to answer that.' Do NOT make up data. Provide specific numbers from the data.

USER QUESTION: ${query}

CONTEXT:
${context || 'No specific data found for this query.'}

Answer in clear, professional English. Use bullet points if helpful. Do NOT use markdown code fences.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt
    });

    const sources: string[] = [];
    if (context.includes('RECENT_COMPLAINTS_SAMPLE:') || context.includes('CATEGORY_COUNTS:')) sources.push('complaints');
    if (context.includes('CAMPUS_ROOMS:')) sources.push('rooms');
    if (context.includes('CAMPUS_BUILDINGS:')) sources.push('buildings');
    if (context.includes('MAINTENANCE_STAFF:')) sources.push('technicians');

    return NextResponse.json({
      answer: response.text,
      sources: sources.length > 0 ? sources : ['general']
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Chatbot request failed';
    console.error('CHATBOT ERROR:', msg);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota') || msg.includes('Too Many Requests')) {
      return NextResponse.json({
        answer: 'AI assistant is temporarily unavailable because the current AI quota has been reached. Core campus data and complaint management remain available.',
        isQuotaExceeded: true,
        sources: ['system']
      }, { status: 200 });
    }
    const status = msg.includes('Admin SDK is not configured') ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

