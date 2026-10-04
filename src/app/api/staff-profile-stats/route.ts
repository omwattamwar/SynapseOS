import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get('uid');
    const role = searchParams.get('role');

    if (!uid || !role) {
      return NextResponse.json({ error: 'Missing uid or role' }, { status: 400 });
    }

    const complaintsRef = collection(db, 'complaints');
    const stats: { label: string, value: string | number }[] = [];

    if (role === 'maintenance') {
      const q = query(complaintsRef, where('assigned_to', '==', uid));
      const snaps = await getDocs(q);
      const docs = snaps.docs.map(d => d.data());

      // Assigned Today
      const today = new Date().toDateString();
      const assignedToday = docs.filter(c => c.created_at && new Date(c.created_at).toDateString() === today).length;

      // Completed Total
      const completed = docs.filter(c => c.status === 'resolved' || c.status === 'verified');
      
      // Avg Resolution Time
      let totalTime = 0;
      let timeCount = 0;
      let onTimeCount = 0;
      
      completed.forEach(c => {
        if (c.created_at && c.updated_at) {
          const start = new Date(c.created_at).getTime();
          const end = new Date(c.updated_at).getTime();
          if (end > start) {
            totalTime += (end - start);
            timeCount++;
          }
        }
        if (c.sla_deadline && c.updated_at) {
          if (new Date(c.updated_at).getTime() <= new Date(c.sla_deadline).getTime()) {
            onTimeCount++;
          }
        }
      });

      const avgRes = timeCount > 0 ? (totalTime / timeCount / (1000 * 60 * 60)).toFixed(1) : "—";
      const onTimeRate = completed.length > 0 ? Math.round((onTimeCount / completed.length) * 100) + "%" : "—";

      stats.push(
        { label: "Assigned Today", value: assignedToday || "—" },
        { label: "Completed Total", value: completed.length || "—" },
        { label: "Avg Resolution Time", value: avgRes !== "—" ? `${avgRes}h` : "—" },
        { label: "On-Time Rate", value: onTimeRate }
      );
    } else if (role === 'admin') {
      const snaps = await getDocs(complaintsRef);
      const docs = snaps.docs.map(d => d.data());

      // Complaints Managed (status != 'open')
      const managed = docs.filter(c => c.status !== 'open').length;
      
      // Active Escalations
      const escalations = docs.filter(c => c.status === 'escalated').length;

      // Avg Response Time (created to assigned)
      let totalTime = 0;
      let timeCount = 0;
      docs.forEach(c => {
        if (c.created_at && c.updated_at && c.assigned_to) {
          // Approximate assigned_at as updated_at for simplification in this prototype
          const start = new Date(c.created_at).getTime();
          const end = new Date(c.updated_at).getTime();
          if (end > start) {
            totalTime += (end - start);
            timeCount++;
          }
        }
      });
      const avgRes = timeCount > 0 ? (totalTime / timeCount / (1000 * 60 * 60)).toFixed(1) : "—";

      // Departments
      const depts = new Set(docs.filter(c => c.status !== 'resolved' && c.status !== 'verified' && c.department).map(c => c.department));

      stats.push(
        { label: "Complaints Managed", value: managed || "—" },
        { label: "Active Escalations", value: escalations || "—" },
        { label: "Avg Response Time", value: avgRes !== "—" ? `${avgRes}h` : "—" },
        { label: "Departments", value: depts.size || "—" }
      );
    } else if (role === 'super_admin') {
      const cSnaps = await getDocs(complaintsRef);
      const cDocs = cSnaps.docs.map(d => d.data());
      
      const total = cDocs.length;
      const resolved = cDocs.filter(c => c.status === 'resolved' || c.status === 'verified').length;
      const resRate = total > 0 ? Math.round((resolved / total) * 100) + "%" : "—";

      const pSnaps = await getDocs(query(collection(db, 'profiles'), where('accountType', '==', 'staff')));
      const activeStaff = pSnaps.size;

      let roomHealthTotal = 0;
      let roomHealthCount = 0;
      const rSnaps = await getDocs(collection(db, 'rooms'));
      rSnaps.docs.forEach(r => {
        if (r.data().health_score) {
          roomHealthTotal += r.data().health_score;
          roomHealthCount++;
        }
      });
      const campusHealth = roomHealthCount > 0 ? Math.round(roomHealthTotal / roomHealthCount) + "%" : "—";

      stats.push(
        { label: "Total Complaints", value: total || "—" },
        { label: "Resolution Rate", value: resRate },
        { label: "Active Staff", value: activeStaff || "—" },
        { label: "Campus Health", value: campusHealth }
      );
    }

    return NextResponse.json({ stats });
  } catch (error: any) {
    console.error("Staff Stats API Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

