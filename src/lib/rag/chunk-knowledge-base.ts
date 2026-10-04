import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
const KB_DIR = path.join(process.cwd(), 'src/data/knowledge-base');
const OUTPUT_FILE = path.join(KB_DIR, 'embeddings.json');

const CHUNK_SIZE = 400;
const CHUNK_OVERLAP = 50;

function chunkText(text: string, filename: string) {
  const chunks = [];
  let startIndex = 0;
  let chunkIdx = 0;

  while (startIndex < text.length) {
    let endIndex = startIndex + CHUNK_SIZE;
    if (endIndex > text.length) {
      endIndex = text.length;
    }
    
    // Adjust end index to not cut off words mid-way if possible
    if (endIndex < text.length) {
      const lastSpace = text.lastIndexOf(' ', endIndex);
      if (lastSpace > startIndex) {
        endIndex = lastSpace;
      }
    }

    chunks.push({
      id: `${filename.replace('.md', '')}_chunk_${chunkIdx}`,
      source: filename,
      content: text.substring(startIndex, endIndex).trim()
    });

    if (endIndex >= text.length) break;

    const nextStartIndex = endIndex - CHUNK_OVERLAP;
    startIndex = Math.max(startIndex + 1, nextStartIndex);
    chunkIdx++;
  }
  return chunks;
}

async function main() {
  const files = fs.readdirSync(KB_DIR).filter(f => f.endsWith('.md'));
  const allChunks = [];

  for (const file of files) {
    const text = fs.readFileSync(path.join(KB_DIR, file), 'utf-8');
    const chunks = chunkText(text, file);
    allChunks.push(...chunks);
  }

  console.log(`Created ${allChunks.length} chunks from ${files.length} files.`);
  console.log('Generating embeddings...');

  const finalChunks = [];
  for (let i = 0; i < allChunks.length; i++) {
    const chunk = allChunks[i];
    try {
      const response = await ai.models.embedContent({
        model: 'text-embedding-004',
        contents: chunk.content
      });
      finalChunks.push({
        ...chunk,
        embedding: response.embeddings![0].values! as number[]
      });
      console.log(`Embedded ${i + 1}/${allChunks.length}`);
    } catch (e) {
      console.error(`Failed to embed chunk ${chunk.id}. Using mock embedding.`);
      const mockVector = Array.from({ length: 768 }, () => Math.random() - 0.5);
      finalChunks.push({
        ...chunk,
        embedding: mockVector
      });
    }
    // small delay to prevent rate limit
    await new Promise(r => setTimeout(r, 250));
  }

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify({ chunks: finalChunks }, null, 2));
  console.log(`Saved ${finalChunks.length} embedded chunks to ${OUTPUT_FILE}`);
}

main().catch(console.error);
