import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  console.log('Gemini key loaded:', process.env.GEMINI_API_KEY ? 'YES' : 'NO');
  try {
    const { month, year } = await req.json();

    if (!month || !year) {
      return NextResponse.json({ error: 'Month and year are required' }, { status: 400 });
    }

    if (!process.env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY is missing');
      return NextResponse.json({ error: 'GEMINI_API_KEY is missing' }, { status: 500 });
    }

    // Determine the start and end of the requested month
    const monthIndex = new Date(`${month} 1, ${year}`).getMonth();
    const startDate = new Date(year, monthIndex, 1).toISOString();
    const endDate = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999).toISOString();

    const q = query(
      collection(db, 'complaints'),
      where('created_at', '>=', startDate),
      where('created_at', '<=', endDate)
    );

    const snapshot = await getDocs(q);
    const totalComplaints = snapshot.size;

    if (totalComplaints === 0) {
      return NextResponse.json({
        report: `No complaints were recorded in ${month} ${year}. The report cannot be generated.`,
        generatedAt: new Date().toISOString()
      });
    }

    const categories: Record<string, number> = {};
    const statuses: Record<string, number> = {};
    const buildingCounts: Record<string, number> = {};
    const roomCounts: Record<string, number> = {};
    
    let totalResolutionHours = 0;
    let resolvedCount = 0;
    let escalationCount = 0;

    snapshot.docs.forEach(docSnap => {
      const c = docSnap.data();
      
      // Category breakdown
      const cat = c.category || 'Other';
      categories[cat] = (categories[cat] || 0) + 1;
      
      // Status breakdown
      const status = c.status || 'open';
      statuses[status] = (statuses[status] || 0) + 1;
      
      // Building breakdown
      if (c.building_id) buildingCounts[c.building_id] = (buildingCounts[c.building_id] || 0) + 1;
      if (c.room_id) roomCounts[c.room_id] = (roomCounts[c.room_id] || 0) + 1;

      // Resolution time
      if (['resolved', 'verified'].includes(status) && c.resolved_at) {
        const created = new Date(c.created_at).getTime();
        const resolved = new Date(c.resolved_at).getTime();
        if (resolved > created) {
          totalResolutionHours += (resolved - created) / (1000 * 60 * 60);
          resolvedCount++;
        }
      }

      // Escalations
      if (status === 'escalated' || c.escalatedAt) {
        escalationCount++;
      }
    });

    const avgHours = resolvedCount > 0 ? (totalResolutionHours / resolvedCount).toFixed(1) : 0;
    
    // Chronic Issues Detected
    let chronicCount = 0;
    Object.values(roomCounts).forEach(count => {
      if (count > 2) chronicCount++; // Room with > 2 complaints
    });

    // Top 3 Problematic Rooms
    const topRooms = Object.entries(roomCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([roomId, count]) => `Room ID ${roomId} (${count} complaints)`)
      .join(', ') || 'None identified';

    const prompt = `You are an infrastructure analyst for a college campus. Write a professional monthly executive report based on the following data.

MONTH: ${month} ${year}

DATA:
- Total Complaints: ${totalComplaints}
- Category Breakdown: ${JSON.stringify(categories)}
- Status Breakdown: ${JSON.stringify(statuses)}
- Building Breakdown: ${JSON.stringify(buildingCounts)}
- Average Resolution Time: ${avgHours} hours
- Escalations: ${escalationCount}
- Chronic Issues Detected: ${chronicCount}
- Most Problematic Rooms: ${topRooms}

Write the report in this structure:

1. EXECUTIVE SUMMARY (2-3 sentences summarizing the month)
2. KEY METRICS (bullet list of the most important numbers)
3. TRENDS & PATTERNS (what increased or decreased, and why it might have happened)
4. CRITICAL ISSUES (highlight any escalations or chronic problems)
5. RECOMMENDATIONS (3-4 concrete actions the administration should take)
6. OUTLOOK (what to expect next month based on current data)

Write in clear, professional English. Do NOT invent numbers. Only use the data provided. If a data point is missing, skip it. Do NOT include markdown code fences - just return the plain text report.`;

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    
    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt
    });

    const reportText = response.text || '';

    return NextResponse.json({
      report: reportText.trim(),
      generatedAt: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('GEMINI FULL ERROR:', error);
    console.error('GEMINI ERROR MESSAGE:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

