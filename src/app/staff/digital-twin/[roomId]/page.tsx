"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import Link from "next/link";
import { ArrowLeft, Activity, Image as ImageIcon } from "lucide-react";

export default function RoomDetailView({ params }: { params: { roomId: string } }) {
  const [room, setRoom] = useState<any>(null);
  const [bldg, setBldg] = useState<any>(null);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDetails() {
      try {
        const rSnap = await getDoc(doc(db, "rooms", params.roomId));
        if (rSnap.exists()) {
          const rData = rSnap.data();
          setRoom({ id: rSnap.id, ...rData });
          if (rData.building_id) {
            const bSnap = await getDoc(doc(db, "buildings", rData.building_id));
            if (bSnap.exists()) setBldg(bSnap.data());
          }
        }
        
        const qComp = query(collection(db, "complaints"));
        const cSnap = await getDocs(qComp);
        const allComps = cSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
        // Filter strictly client side
        const roomComps = allComps.filter(c => c.room_id === params.roomId || c.room === params.roomId);
        roomComps.sort((a,b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        setComplaints(roomComps);

        let activeCount = 0;
        let recurringCount = 0;
        let reopenedCount = 0;
        let latestUpdate = 0;
        let latestActiveComplaint: any = null;

        roomComps.forEach(c => {
          const status = (c.status || '').toLowerCase();
          if (['open', 'assigned', 'in_progress', 'escalated'].includes(status)) {
            activeCount++;
            if (!latestActiveComplaint || (new Date(c.created_at || 0).getTime() > new Date(latestActiveComplaint.created_at || 0).getTime())) {
              latestActiveComplaint = c;
            }
          }
          if (c.state_reconciliation?.state === 'RECURRING_ISSUE') recurringCount++;
          if (c.state_reconciliation?.state === 'REOPENED_ISSUE') reopenedCount++;
          
          const uTime = c.updated_at ? new Date(c.updated_at).getTime() : new Date(c.created_at || 0).getTime();
          if (uTime > latestUpdate) latestUpdate = uTime;
        });

        let infrastructure_state = 'HEALTHY';
        if (activeCount > 0) infrastructure_state = 'ACTIVE_ISSUE';
        if (reopenedCount > 0 && activeCount > 0) infrastructure_state = 'REOPENED_ISSUE';
        if (recurringCount > 0 && activeCount > 0) infrastructure_state = 'RECURRING_ISSUE';

        let evidence_status = 'SUFFICIENT';
        if (latestActiveComplaint) {
          evidence_status = latestActiveComplaint.uncertainty_assessment?.status || 'UNKNOWN';
        }

        // Dynamically compute health score on the fly
        const active = roomComps.filter(c => ['open', 'assigned', 'in_progress', 'escalated'].includes((c.status || '').toLowerCase())).length;
        const resolved = roomComps.filter(c => ['resolved', 'verified', 'closed', 'completed'].includes((c.status || '').toLowerCase())).length;
        let calcScore = 100 - (active * 8) - (resolved * 2);
        calcScore = Math.max(0, Math.min(100, calcScore));

        setRoom((prev: any) => ({
          ...prev,
          health_score: calcScore,
          infrastructure_state,
          evidence_status,
          recurring_issues: recurringCount,
          reopened_issues: reopenedCount,
          last_updated: latestUpdate ? new Date(latestUpdate).toISOString() : 'UNKNOWN'
        }));

        setLoading(false);
      } catch (error) {
        console.error(error);
        setLoading(false);
      }
    }
    fetchDetails();
  }, [params.roomId]);

  if (loading) {
    return <div className="p-8 text-slate-500 animate-pulse font-medium">Loading digital twin room details...</div>;
  }
  
  if (!room) {
    return (
      <div className="p-8 space-y-4">
        <div className="text-red-500 font-bold text-lg">Room not found</div>
        <Link href="/staff/digital-twin" className="text-blue-500 underline">Back to Digital Twin</Link>
      </div>
    );
  }

  const catBreakdown = complaints.reduce((acc: any, c) => {
    acc[c.category] = (acc[c.category] || 0) + 1;
    return acc;
  }, {});

  const hs = room.health_score ?? 100;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <Link href="/staff/digital-twin" className="inline-flex items-center text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors">
        <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
      </Link>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="flex-1 space-y-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{room.name}</h1>
            <p className="text-slate-500 dark:text-slate-400 font-medium text-lg">{bldg?.name || 'Unknown Building'}</p>
            
            <div className="mt-8 flex items-center gap-6">
              <div className="flex-1 max-w-[200px]">
                <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2"><Activity className="h-4 w-4"/> Health Score</div>
                <div className={`text-4xl font-bold ${hs < 40 ? 'text-red-600' : hs < 60 ? 'text-yellow-600' : 'text-green-600'}`}>
                  {hs}/100
                </div>
              </div>
              <div className="flex-1 max-w-[200px]">
                <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1">Total Complaints</div>
                <div className="text-4xl font-bold text-slate-900 dark:text-white">{complaints.length}</div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">Category Breakdown</h2>
            <div className="space-y-3">
              {Object.entries(catBreakdown).map(([cat, count]: any) => (
                <div key={cat} className="flex items-center gap-4">
                  <div className="w-1/3 text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{cat}</div>
                  <div className="flex-1 h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.max(2, (count / complaints.length) * 100)}%` }}></div>
                  </div>
                  <div className="w-8 text-right text-sm font-bold">{count}</div>
                </div>
              ))}
              {complaints.length === 0 && <p className="text-slate-500 text-sm">No complaints recorded for this room.</p>}
            </div>
          </div>
        </div>

        <div className="w-full md:w-1/3 lg:w-2/5 space-y-6">
          
          <div className="bg-indigo-50 dark:bg-indigo-950/30 p-6 rounded-xl shadow-sm border border-indigo-200 dark:border-indigo-800">
            <h2 className="text-xl font-bold text-indigo-900 dark:text-indigo-100 mb-4 flex items-center">
              Infrastructure State
            </h2>
            <div className="space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-indigo-100 dark:border-indigo-900/50">
                <span className="text-sm font-semibold text-indigo-700/80 dark:text-indigo-300">State Indicator</span>
                <span className="text-sm font-bold text-indigo-900 dark:text-indigo-50 bg-white dark:bg-indigo-900 px-2 py-1 rounded shadow-sm">
                  {room.infrastructure_state?.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between items-center pb-3 border-b border-indigo-100 dark:border-indigo-900/50">
                <span className="text-sm font-semibold text-indigo-700/80 dark:text-indigo-300">Evidence Status</span>
                <span className="text-sm font-bold text-indigo-900 dark:text-indigo-50">
                  {room.evidence_status?.replace('_', ' ')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <span className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1">Recurring</span>
                  <span className="text-lg font-bold text-indigo-900 dark:text-indigo-50">{room.recurring_issues || 0}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1">Reopened</span>
                  <span className="text-lg font-bold text-indigo-900 dark:text-indigo-50">{room.reopened_issues || 0}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 h-full flex flex-col">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">Recent Photos</h2>
            <div className="grid grid-cols-2 gap-3 flex-1">
              {complaints.filter(c => c.before_photo_url || c.image_url).slice(0, 4).map(c => (
                <div key={c.id} className="aspect-square bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden relative group">
                  <img src={c.before_photo_url || c.image_url} alt="Issue" className="w-full h-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2 translate-y-full group-hover:translate-y-0 transition-transform">
                    <p className="text-white text-[10px] truncate">{c.category}</p>
                  </div>
                </div>
              ))}
              {complaints.filter(c => c.before_photo_url || c.image_url).length === 0 && (
                <div className="col-span-2 aspect-video flex flex-col items-center justify-center text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
                  <ImageIcon className="h-8 w-8 mb-2 opacity-50" />
                  <span className="text-xs">No photos attached</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Complete Complaint History</h2>
        <div className="space-y-4">
          {complaints.map(c => (
            <Link key={c.id} href={`/staff/complaints/${c.id}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-lg border border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${c.ai_severity === 'CRITICAL' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}>{c.ai_severity || 'LOW'}</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-slate-100 dark:bg-slate-700">{c.status}</span>
                    <span className="text-xs text-slate-400">#{c.id.substring(0,8)}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-1">{c.category}</h3>
                  <p className="text-xs text-slate-500 line-clamp-1">{c.description}</p>
                </div>
                <div className="text-right sm:w-32 shrink-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-300">{c.created_at ? new Date(c.created_at).toLocaleDateString() : 'N/A'}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{c.user_name || 'Student'}</div>
                </div>
              </div>
            </Link>
          ))}
          {complaints.length === 0 && <p className="text-slate-500 italic">No historical records for this room.</p>}
        </div>
      </div>
    </div>
  );
}


