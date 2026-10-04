"use client";

import { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, onSnapshot, query } from "firebase/firestore";
import DigitalTwinTabs from "@/components/DigitalTwinTabs";
import RoomHealthGrid from "./RoomHealthGrid";
import TopUnhealthySidebar from "./TopUnhealthySidebar";
import ReasonAnalysisPanel from "./ReasonAnalysisPanel";
import { 
  calculateRoomHealth, 
  calculateHealthScore, 
  matchComplaintToRoom, 
  matchComplaintToBuilding, 
  isActiveComplaint, 
  isResolvedComplaint 
} from "@/lib/health-calculator";
import CampusIntelligenceDashboard from "./CampusIntelligenceDashboard";

export default function DigitalTwinClient() {
  const [activeTab, setActiveTab] = useState<"Campus" | "Dashboard" | "2D" | "3D">("Campus");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Data
  const [rooms, setRooms] = useState<any[]>([]);
  const [bldgs, setBldgs] = useState<any[]>([]);
  const [processedRooms, setProcessedRooms] = useState<any[]>([]);
  const [reasonStats, setReasonStats] = useState<any>(null);

  // For existing map components
  const [rawComplaints, setRawComplaints] = useState<any[]>([]);
  const [floors, setFloors] = useState<any[]>([]);
  const [chronicRooms, setChronicRooms] = useState<string[]>([]);

  useEffect(() => {
    let unsubscribeComplaints: (() => void) | null = null;

    async function init() {
      try {
        setLoading(true);

        const [bldgsSnap, floorsSnap, roomsSnap] = await Promise.all([
          getDocs(query(collection(db, 'buildings'))),
          getDocs(query(collection(db, 'floors'))),
          getDocs(query(collection(db, 'rooms')))
        ]);

        const buildingsData = bldgsSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
        const floorsData = floorsSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
        const roomsData = roomsSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));

        setBldgs(buildingsData);
        setFloors(floorsData);
        setRooms(roomsData);

        const bldgMap = Object.fromEntries(buildingsData.map(b => [b.id, b.name]));

        // Real-time listener for complaints
        unsubscribeComplaints = onSnapshot(collection(db, 'complaints'), (compSnap) => {
          const complaintsData = compSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));

          const now = new Date();
          const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
          const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();

          const globalCategoryCountsThisMonth: Record<string, number> = {};
          const globalCategoryCountsLastMonth: Record<string, number> = {};
          let totalThisMonth = 0;
          let totalLastMonth = 0;

          // 1. Process Rooms
          const pRooms = roomsData.map(room => {
            const roomComplaints = complaintsData.filter(c => matchComplaintToRoom(c, room));
            
            let activeCount = 0;
            let openCount = 0;
            let resolvedCount = 0;
            let recurringCount = 0;
            let reopenedCount = 0;
            let thisMonthCount = 0;
            let lastMonthCount = 0;
            const catBreakdown: Record<string, number> = {};

            let latestUpdate = 0;
            let latestActiveComplaint: any = null;

            roomComplaints.forEach(c => {
              const status = (c.status || '').toLowerCase();
              if (isActiveComplaint(status)) {
                activeCount++;
                if (status === 'open' || status === 'submitted') openCount++;
                if (!latestActiveComplaint || (new Date(c.created_at || 0).getTime() > new Date(latestActiveComplaint.created_at || 0).getTime())) {
                  latestActiveComplaint = c;
                }
              } else if (isResolvedComplaint(status)) {
                resolvedCount++;
              }

              if (c.state_reconciliation?.state === 'RECURRING_ISSUE') recurringCount++;
              if (c.state_reconciliation?.state === 'REOPENED_ISSUE') reopenedCount++;

              const cat = c.category || 'Unknown';
              catBreakdown[cat] = (catBreakdown[cat] || 0) + 1;

              const cTime = c.created_at ? new Date(c.created_at).getTime() : 0;
              const uTime = c.updated_at ? new Date(c.updated_at).getTime() : cTime;
              if (uTime > latestUpdate) latestUpdate = uTime;

              if (cTime >= startOfThisMonth) {
                thisMonthCount++;
                globalCategoryCountsThisMonth[cat] = (globalCategoryCountsThisMonth[cat] || 0) + 1;
                totalThisMonth++;
              } else if (cTime >= startOfLastMonth && cTime < startOfThisMonth) {
                lastMonthCount++;
                globalCategoryCountsLastMonth[cat] = (globalCategoryCountsLastMonth[cat] || 0) + 1;
                totalLastMonth++;
              }
            });

            let infrastructure_state = 'HEALTHY';
            if (activeCount > 0) infrastructure_state = 'ACTIVE_ISSUE';
            if (reopenedCount > 0 && activeCount > 0) infrastructure_state = 'REOPENED_ISSUE';
            if (recurringCount > 0 && activeCount > 0) infrastructure_state = 'RECURRING_ISSUE';

            let evidence_status = 'SUFFICIENT';
            if (latestActiveComplaint) {
              evidence_status = latestActiveComplaint.uncertainty_assessment?.status || 'UNKNOWN';
            }

            let primaryCategory = 'None';
            let maxCatCount = 0;
            Object.entries(catBreakdown).forEach(([cat, count]) => {
              if (count > maxCatCount) {
                maxCatCount = count;
                primaryCategory = cat;
              }
            });

            return {
              ...room,
              buildingName: bldgMap[room.building_id] || 'Unknown Building',
              active_complaint_count: activeCount,
              total_complaint_count: roomComplaints.length,
              health_score: calculateRoomHealth(roomComplaints),
              primary_category: primaryCategory,
              category_breakdown: catBreakdown,
              delta: thisMonthCount - lastMonthCount,
              infrastructure_state,
              open_issues: openCount,
              resolved_issues: resolvedCount,
              recurring_issues: recurringCount,
              reopened_issues: reopenedCount,
              evidence_status,
              last_updated: latestUpdate ? new Date(latestUpdate).toISOString() : 'UNKNOWN'
            };
          });

          // 2. Process Buildings with Live Health, Defect Counts, and Maintenance States
          const pBldgs = buildingsData.map(b => {
            const bComplaints = complaintsData.filter(c => matchComplaintToBuilding(c, b));
            const activeCount = bComplaints.filter(c => isActiveComplaint(c.status)).length;
            const resolvedCount = bComplaints.filter(c => isResolvedComplaint(c.status)).length;

            const hasUnderMaintenance = bComplaints.some(c => {
              const s = (c.status || '').toLowerCase();
              return s === 'in_progress' || s === 'need_more_time';
            });
            const hasPendingVerification = bComplaints.some(c => (c.status || '').toLowerCase() === 'resolved_pending_verification');

            const healthScore = calculateHealthScore(bComplaints);

            let maintenance_state = 'NORMAL';
            if (hasUnderMaintenance) maintenance_state = 'UNDER_MAINTENANCE';
            else if (hasPendingVerification) maintenance_state = 'AWAITING_VERIFICATION';
            else if (activeCount > 0) maintenance_state = 'DEFECTS_REPORTED';

            let status_label = 'HEALTHY';
            if (healthScore < 50) status_label = 'CRITICAL';
            else if (healthScore < 80) status_label = 'ATTENTION';

            return {
              ...b,
              healthScore,
              health_score: healthScore,
              active_issue_count: activeCount,
              resolved_count: resolvedCount,
              maintenance_state,
              status_label
            };
          });

          // 3. Top 5 categories global
          const topCategories = Object.entries(globalCategoryCountsThisMonth)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([cat, count]) => {
              const lastMonth = globalCategoryCountsLastMonth[cat] || 0;
              return { name: cat, count, delta: count - lastMonth };
            });

          setBldgs(pBldgs);
          setRawComplaints(complaintsData);
          setProcessedRooms(pRooms);
          setReasonStats({
            topCategories,
            totalThisMonth,
            totalLastMonth,
            deltaTotal: totalThisMonth - totalLastMonth,
            pctChange: totalLastMonth === 0 ? 100 : Math.round(((totalThisMonth - totalLastMonth) / totalLastMonth) * 100)
          });

          // 4. Compute chronic rooms
          const chronic = pRooms.filter(r => r.total_complaint_count >= 3).map(r => r.id);
          setChronicRooms(chronic);

          setLoading(false);
        }, (err) => {
          console.error("Firestore complaints snapshot error in DigitalTwin:", err);
          setError(err.message || "Failed to listen to live complaints");
          setLoading(false);
        });

      } catch (err: any) {
        console.error(err);
        setError(err.message || "Failed to load digital twin data");
        setLoading(false);
      }
    }

    init();

    return () => {
      if (unsubscribeComplaints) {
        unsubscribeComplaints();
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="flex gap-2 mb-4">
          <div className="h-10 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div>
          <div className="h-10 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div>
        </div>
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="h-32 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>)}
          </div>
          <div className="w-full lg:w-1/3 space-y-4">
            <div className="h-96 bg-slate-200 dark:bg-slate-700 rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-red-50 text-red-700 border border-red-200 rounded-xl">
        <h3 className="font-bold mb-2">Data Fetching Failed</h3>
        <p className="font-mono text-sm">{error}</p>
      </div>
    );
  }

  if (processedRooms.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-16 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
        <div className="bg-slate-100 dark:bg-slate-700 p-4 rounded-full mb-4">
          <svg className="w-12 h-12 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">No campus data available</h3>
        <p className="text-slate-500 mt-2 text-center max-w-md">Buildings and rooms must be configured by the administrator before the Digital Twin can visualize data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex border-b border-slate-200 dark:border-slate-700">
        <button
          onClick={() => setActiveTab("Campus")}
          className={`px-4 py-2 font-semibold text-sm border-b-2 ${activeTab === 'Campus' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Overview
        </button>
        <button
          onClick={() => setActiveTab("Dashboard")}
          className={`px-4 py-2 font-semibold text-sm border-b-2 ${activeTab === 'Dashboard' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Health Dashboard
        </button>
        <button
          onClick={() => setActiveTab("2D")}
          className={`px-4 py-2 font-semibold text-sm border-b-2 ${activeTab === '2D' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          2D Map
        </button>
        <button
          onClick={() => setActiveTab("3D")}
          className={`px-4 py-2 font-semibold text-sm border-b-2 ${activeTab === '3D' ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          3D View
        </button>
      </div>

      {activeTab === 'Campus' ? (
        <CampusIntelligenceDashboard
          rooms={processedRooms}
          buildings={bldgs}
          complaints={rawComplaints}
        />
      ) : activeTab === 'Dashboard' ? (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1">
            <RoomHealthGrid rooms={processedRooms} />
          </div>
          <div className="w-full lg:w-1/3 flex flex-col gap-6">
            <div className="sticky top-6 space-y-6">
              <TopUnhealthySidebar rooms={processedRooms} />
              <ReasonAnalysisPanel stats={reasonStats} />
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden relative">
          <DigitalTwinTabs 
            buildings={bldgs} 
            floors={floors} 
            rooms={rooms} 
            complaints={rawComplaints.filter(c => isActiveComplaint(c.status))}
            chronicRooms={chronicRooms}
          />
        </div>
      )}
    </div>
  );
}
