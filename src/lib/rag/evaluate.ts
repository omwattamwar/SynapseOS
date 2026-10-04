import fs from 'fs';
import path from 'path';
import { retrieveRelevantChunks } from './retrieve';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

async function evaluate() {
  const testDataPath = path.join(process.cwd(), 'src/data/knowledge-base/test-questions.json');
  const testData = JSON.parse(fs.readFileSync(testDataPath, 'utf-8'));

  let correctRetrievals = 0;
  let totalPrecision = 0;
  let totalRecall = 0;
  const failedCases = [];

  console.log(`Starting RAG evaluation on ${testData.length} questions...`);

  for (let i = 0; i < testData.length; i++) {
    const { question, expectedKeywords, source } = testData[i];
    
    // Slight delay to prevent rate limits
    await new Promise(r => setTimeout(r, 200));

    try {
      const chunks = await retrieveRelevantChunks(question, 3);
      const retrievedContent = chunks.map(c => c.content.toLowerCase()).join(' ');

      let keywordsFound = 0;
      for (const kw of expectedKeywords) {
        if (retrievedContent.includes(kw.toLowerCase())) {
          keywordsFound++;
        }
      }

      // Precision: (keywords found) / (keywords in expected list)
      // Actually standard NLP precision would be retrieved vs relevant chunks.
      // We will use standard keyword matching for this basic evaluation as per prompt.
      
      const isCorrect = keywordsFound === expectedKeywords.length;
      if (isCorrect) {
        correctRetrievals++;
      } else {
        failedCases.push(`Q: "${question}" — keywords not found`);
      }

      const precision = keywordsFound / expectedKeywords.length;
      const recall = keywordsFound / expectedKeywords.length; // Simplified for keywords

      totalPrecision += precision;
      totalRecall += recall;

    } catch (e: any) {
      console.error(`Error on question "${question}":`, e.message);
      failedCases.push(`Q: "${question}" — ERROR: ${e.message}`);
    }
  }

  const avgPrecision = totalPrecision / testData.length;
  const avgRecall = totalRecall / testData.length;
  const f1 = (2 * avgPrecision * avgRecall) / (avgPrecision + avgRecall || 1);

  console.log('\n=== RAG Evaluation Report ===');
  console.log(`Total test questions: ${testData.length}`);
  console.log(`Correct retrievals: ${correctRetrievals}`);
  console.log(`Precision: ${avgPrecision.toFixed(3)}`);
  console.log(`Recall: ${avgRecall.toFixed(3)}`);
  console.log(`F1 Score: ${f1.toFixed(3)}`);
  console.log('Failed cases:');
  failedCases.forEach(fc => console.log(`  - ${fc}`));
}

evaluate().catch(console.error);
