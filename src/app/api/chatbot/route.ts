import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { fetchContextForQuery } from '@/lib/chatbot-rag';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  console.log('Gemini key loaded:', process.env.GEMINI_API_KEY ? 'YES' : 'NO');
  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is missing");
      return NextResponse.json({ error: "GEMINI_API_KEY is missing" }, { status: 500 });
    }

    const body = await req.json();
    const { query } = body;
    
    if (!query) {
      return NextResponse.json({ error: "Query is required" }, { status: 400 });
    }

    const context = await fetchContextForQuery(query);
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    const prompt = `You are an admin assistant for SynapseOS, a campus infrastructure management system. Answer the user's question using ONLY the data provided below. If the data does not contain the answer, say 'I don't have enough data to answer that.' Do NOT make up data. Provide specific numbers from the data.

USER QUESTION: ${query}

CONTEXT:
${context || 'No specific data found for this query.'}

Answer in clear, professional English. Use bullet points if helpful. Do NOT use markdown code fences.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt
    });

    let sources: string[] = [];
    if (context.includes("COMPLAINTS:")) sources.push("complaints");
    if (context.includes("ROOMS:")) sources.push("rooms");
    if (context.includes("BUILDINGS:")) sources.push("buildings");
    if (context.includes("TECHNICIANS:")) sources.push("technicians");

    return NextResponse.json({ 
      answer: response.text, 
      sources: sources.length > 0 ? sources : ["general"]
    });
  } catch (error: any) {
    console.error('GEMINI FULL ERROR:', error);
    console.error('GEMINI ERROR MESSAGE:', error.message);
    const msg = error.message || '';
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota') || msg.includes('Too Many Requests')) {
      return NextResponse.json({ 
        answer: "AI assistant is temporarily unavailable because the current AI quota has been reached. Core campus data and complaint management remain available.",
        isQuotaExceeded: true,
        sources: ["system"]
      }, { status: 200 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

