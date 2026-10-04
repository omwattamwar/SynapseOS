import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const runtime = 'nodejs';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function POST(req: Request) {
  console.log('Gemini key loaded:', process.env.GEMINI_API_KEY ? 'YES' : 'NO');
  try {
    const formData = await req.formData();
    const file = formData.get('audio') as Blob;
    const language = formData.get('language') as string || 'English';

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
      model: 'gemini-3.6-flash',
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

  } catch (error: any) {
    console.error('GEMINI FULL ERROR:', error);
    console.error('GEMINI ERROR MESSAGE:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

