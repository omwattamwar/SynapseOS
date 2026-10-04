import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const runtime = 'nodejs';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function POST(req: Request) {
  try {
    const { transcript, language } = await req.json();

    if (!transcript || transcript.trim().length === 0) {
      return NextResponse.json(
        { error: 'Empty transcript' },
        { status: 400 }
      );
    }

    console.log('Analyzing voice complaint:', transcript);
    console.log('Gemini key loaded:', process.env.GEMINI_API_KEY ? 'YES' : 'NO - MISSING');

    const prompt = `Analyze the following campus infrastructure complaint. The complaint is in ${language}.

Complaint text: "${transcript}"

Return ONLY a valid JSON object with NO extra text, NO markdown, NO code fences.
The JSON must have exactly these fields:
{
  "detectedCategory": "one of: Wall Damage, Pipe Leakage, Electrical Fault, Furniture Damage, Ceiling Leak, Fan/AC Issue, Light Not Working, Lab PC Issue, Wi-Fi Problem, Other",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": a number between 0 and 100,
  "reasoning": "a 1-2 sentence explanation in English",
  "normalizedDescription": "clean English translation of the complaint",
  "urgentKeywords": ["array of urgent safety words found"]
}

Return ONLY the JSON. Start your response with { and end with }`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
    });

    const rawText = response.text;
    console.log('RAW GEMINI RESPONSE:', rawText);

    if (!rawText) {
      throw new Error('Gemini returned empty response');
    }

    // Sanitize and parse JSON
    const cleaned = rawText
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim();

    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');

    if (jsonStart === -1 || jsonEnd === -1) {
      throw new Error('No JSON found in response: ' + rawText);
    }

    const jsonString = cleaned.substring(jsonStart, jsonEnd + 1);
    const parsed = JSON.parse(jsonString);

    console.log('PARSED AI ANALYSIS:', parsed);
    return NextResponse.json(parsed);

  } catch (error: any) {
    console.error('GEMINI FULL ERROR:', error);
    console.error('GEMINI ERROR MESSAGE:', error.message);

    return NextResponse.json(
      { error: 'AI analysis failed', details: error.message },
      { status: 500 }
    );
  }
}

