import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getServerActor } from '@/lib/server-auth';

export const runtime = 'nodejs';

interface ChatMessage {
  role: string;
  content: string;
}

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 503 });
    }

    const { messages } = await req.json();
    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'Messages array is required' }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    // Format conversation history
    let conversationText = '';
    (messages as ChatMessage[]).forEach((m) => {
      conversationText += `${String(m.role || 'user').toUpperCase()}: ${String(m.content || '')}\n\n`;
    });

    const prompt = `You are a helpful assistant that helps students file infrastructure complaints for SynapseOS. Ask clarifying questions one at a time. 
You need to gather: category (e.g. Pipe Leakage, Electrical Fault, Fan/AC Issue, etc.), location (building and room), description, and severity (LOW, MEDIUM, HIGH, CRITICAL).
If you don't have all this info, respond normally to ask the user.
If you HAVE all the required info, respond with a friendly confirmation message AND a JSON block marked exactly by <complaint> tags containing the final complaint data. 

Example of completion:
Thanks! I have everything I need.
<complaint>
{
  "category": "Pipe Leakage",
  "location": "Main Building - Room 205",
  "description": "Water dripping from ceiling",
  "severity": "HIGH"
}
</complaint>

CONVERSATION SO FAR:
${conversationText}

ASSISTANT:`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt
    });

    const reply = response.text || "";
    let isComplete = false;
    let complaintData = null;

    const match = reply.match(/<complaint>([\s\S]*?)<\/complaint>/);
    let cleanReply = reply;

    if (match && match[1]) {
      try {
        complaintData = JSON.parse(match[1].trim());
        isComplete = true;
        cleanReply = reply.replace(/<complaint>[\s\S]*?<\/complaint>/, '').trim();
      } catch (e) {
        console.error("Failed to parse complaint JSON", e);
      }
    }

    return NextResponse.json({ reply: cleanReply, isComplete, complaintData });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to process conversational report';
    console.error('CONVERSATIONAL REPORT ERROR:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

