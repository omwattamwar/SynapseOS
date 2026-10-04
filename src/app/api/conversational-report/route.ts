import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  console.log('Gemini key loaded:', process.env.GEMINI_API_KEY ? 'YES' : 'NO');
  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is missing");
      return NextResponse.json({ error: "GEMINI_API_KEY is missing" }, { status: 500 });
    }

    const { messages } = await req.json();
    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Messages array is required" }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    
    // Format conversation history
    let conversationText = "";
    messages.forEach(m => {
      conversationText += `${m.role.toUpperCase()}: ${m.content}\n\n`;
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
      model: 'gemini-3.6-flash',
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
  } catch (error: any) {
    console.error('GEMINI FULL ERROR:', error);
    console.error('GEMINI ERROR MESSAGE:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

