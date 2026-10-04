import embeddingsData from '@/data/knowledge-base/embeddings.json';
import { GoogleGenAI } from '@google/genai';

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error("Vectors must have the same length");
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function retrieveRelevantChunks(
  userQuery: string,
  topK: number = 3
): Promise<Array<{ content: string; similarity: number; source: string }>> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  
  let queryVector: number[];
  try {
    const response = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: userQuery
    });
    queryVector = response.embeddings![0].values! as number[];
  } catch (e) {
    console.error("Failed to embed user query. Using naive text search fallback.");
    const chunks = embeddingsData.chunks as Array<{ id: string; source: string; content: string; embedding: number[] }>;
    const queryLower = userQuery.toLowerCase();
    const scoredChunks = chunks.map(chunk => {
      let score = 0;
      const contentLower = chunk.content.toLowerCase();
      queryLower.split(' ').forEach(word => {
        if (word.length > 2 && contentLower.includes(word)) score += 1;
      });
      return { content: chunk.content, source: chunk.source, similarity: score };
    });
    scoredChunks.sort((a, b) => b.similarity - a.similarity);
    return scoredChunks.slice(0, topK);
  }
  const chunks = embeddingsData.chunks as Array<{ id: string; source: string; content: string; embedding: number[] }>;

  // 2. Compute cosine similarity against every chunk
  const scoredChunks = chunks.map(chunk => {
    const similarity = cosineSimilarity(queryVector, chunk.embedding);
    return {
      content: chunk.content,
      source: chunk.source,
      similarity
    };
  });

  // 3. Sort by similarity (highest first)
  scoredChunks.sort((a, b) => b.similarity - a.similarity);

  // 4. Return top K chunks
  return scoredChunks.slice(0, topK);
}
