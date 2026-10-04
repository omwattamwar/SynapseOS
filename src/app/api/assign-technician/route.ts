import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { scoreTechnician } from '@/lib/assign-technician';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const { complaintId } = await req.json();
    if (!complaintId) {
      return NextResponse.json({ error: "complaintId is required" }, { status: 400 });
    }

    const complaintSnap = await getDoc(doc(db, 'complaints', complaintId));
    if (!complaintSnap.exists()) {
      return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
    }
    const complaint = { id: complaintSnap.id, ...complaintSnap.data() };

    // Fetch maintenance staff
    // Depending on data structure, could be staffRole === 'maintenance' or role === 'maintenance'
    const profilesSnap = await getDocs(query(collection(db, 'profiles')));
    let techs = profilesSnap.docs
      .map(d => ({ id: d.id, ...d.data() as any }))
      .filter(t => (t.staffRole === 'maintenance' || t.role?.toLowerCase() === 'maintenance') && !t.disabled);

    // Calculate open complaints for workload
    const activeComplaintsSnap = await getDocs(query(collection(db, 'complaints'), where('status', 'in', ['open', 'assigned', 'in_progress', 'escalated'])));
    const activeComplaints = activeComplaintsSnap.docs.map(d => d.data());

    // Map workloads
    const workloadMap: Record<string, number> = {};
    activeComplaints.forEach(c => {
      if (c.assigned_to) {
        workloadMap[c.assigned_to] = (workloadMap[c.assigned_to] || 0) + 1;
      }
    });

    const recommendations = techs.map(tech => {
      tech.currentWorkload = workloadMap[tech.id] || 0;
      const score = scoreTechnician(tech, complaint);
      
      const reasons = [];
      if (score >= 40) reasons.push("Strong skill/department match.");
      else if (score >= 20) reasons.push("General skills suitable for task.");
      
      if (tech.currentWorkload === 0) reasons.push("Currently has 0 open jobs.");
      else if (tech.currentWorkload <= 2) reasons.push(`Low current workload (${tech.currentWorkload} jobs).`);
      else reasons.push(`High workload (${tech.currentWorkload} jobs).`);

      if (tech.availability_status === 'available') reasons.push("Currently available.");
      else reasons.push("Currently marked as busy.");

      reasons.push(`Performance score: ${tech.performance_score || 80}/100.`);

      return {
        techId: tech.id,
        fullName: tech.full_name,
        department: tech.department || 'General Maintenance',
        score: Math.round(score),
        reasons
      };
    });

    recommendations.sort((a, b) => b.score - a.score);

    return NextResponse.json({ recommendations: recommendations.slice(0, 5) });
  } catch (error: any) {
    console.error("Assign Technician API Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

