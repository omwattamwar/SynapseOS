import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getServerActor } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 503 });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const formData = await req.formData();
    const file = formData.get('audio') as Blob | null;
    const language = (formData.get('language') as string) || 'English';

    if (!file) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 });
    }

    // Convert Blob to Base64
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64Audio = buffer.toString('base64');
    
    // Determine mimeType
    const mimeType = file.type || 'audio/webm';

    const prompt = `Transcribe the following audio accurately in the original language (${language}). Do not output anything other than the exact transcript.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: [
        prompt,
        {
          inlineData: {
            data: base64Audio,
            mimeType: mimeType
          }
        }
      ]
    });
    
    const transcript = response.text?.trim() || '';
    return NextResponse.json({ transcript });

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Transcription failed';
    console.error('TRANSCRIBE AUDIO ERROR:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

