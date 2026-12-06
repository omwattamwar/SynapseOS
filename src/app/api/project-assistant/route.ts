import { NextResponse } from 'next/server';
import { retrieveRelevantChunks } from '@/lib/rag/retrieve';
import { GoogleGenAI } from '@google/genai';
import { getServerActor } from '@/lib/server-auth';

export const runtime = 'nodejs';

interface HistoryMessage {
  role: string;
  content: string;
}

export async function POST(req: Request) {
  try {
    const actor = await getServerActor(req);
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { query, conversationHistory = [] } = await req.json();

    if (!query || typeof query !== 'string') {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }

    const chunks = await retrieveRelevantChunks(query, 3);
    const context = chunks.map((c, i) => `[Chunk ${i + 1} - Source: ${c.source}]\n${c.content}`).join('\n\n');

    let historyText = '';
    if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      historyText =
        '\nCONVERSATION HISTORY:\n' +
        (conversationHistory as HistoryMessage[])
          .map((msg) => `${String(msg.role || 'user').toUpperCase()}: ${String(msg.content || '')}`)
          .join('\n') +
        '\n';
    }

    const prompt = `You are the SynapseOS Project Assistant. Answer questions about the SynapseOS campus infrastructure system using ONLY the context provided below.

If the context does not contain the answer, say: "I don't have information about that in my knowledge base. Please ask about SynapseOS features, tech stack, or how to use the app."
${historyText}
CONTEXT:
${context}

USER QUESTION: ${query}

Answer in clear, concise English. Use bullet points if helpful. Cite the source file if relevant (e.g. 'according to 04_how_to_use.md').`;

    let answer = '';
    if (!process.env.GEMINI_API_KEY) {
      answer = '*(Fallback Mode: GEMINI_API_KEY not configured)*\n\nBased on the knowledge base, here is the most relevant information:\n\n';
      chunks.forEach((c) => {
        const snippet = c.content.length > 200 ? c.content.substring(0, 200) + '...' : c.content;
        answer += `- **${c.source}**: ${snippet}\n\n`;
      });
      if (chunks.length === 0) answer += 'No relevant information found.';
    } else {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const response = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: prompt,
        });
        answer = response.text || "I'm sorry, I couldn't generate an answer.";
      } catch {
        console.warn('LLM Generation failed (likely API blocked). Falling back to direct chunk extraction.');
        answer = '*(Fallback Mode: AI Generation Offline)*\n\nBased on the knowledge base, here is the most relevant information:\n\n';
        chunks.forEach((c) => {
          const snippet = c.content.length > 200 ? c.content.substring(0, 200) + '...' : c.content;
          answer += `- **${c.source}**: ${snippet}\n\n`;
        });
        if (chunks.length === 0) answer += 'No relevant information found.';
      }
    }

    const sources = Array.from(new Set(chunks.map((c) => c.source)));
    const avgSimilarity = chunks.length > 0 ? chunks.reduce((sum, c) => sum + c.similarity, 0) / chunks.length : 0;
    const confidence = Math.min(avgSimilarity * 100, 99);

    return NextResponse.json({ answer, sources, confidence });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('Project Assistant Error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
