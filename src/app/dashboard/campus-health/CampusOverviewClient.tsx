"use client";
import { useState, useEffect, useMemo, useCallback } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { getClientAuthHeaders } from "@/lib/client-auth";
import BuildingCard from "./BuildingCard";
import StudentSidebar from "./StudentSidebar";
import BuildingDetailModal from "./BuildingDetailModal";
import RoomDetailModal from "./RoomDetailModal";
import { 
  calculateRoomHealth, 
  calculateBuildingHealth, 
  calculateHealthScore,
  matchComplaintToRoom, 
  matchComplaintToBuilding, 
  isActiveComplaint 
} from "@/lib/health-calculator";

interface CampusOverviewClientProps {
  uid: string;
}

export default function CampusOverviewClient({ uid }: CampusOverviewClientProps) {
  const [loading, setLoading] = useState(true);
  const [rawBuildings, setRawBuildings] = useState<any[]>([]);
  const [rawFloors, setRawFloors] = useState<any[]>([]);
  const [rawRooms, setRawRooms] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const loadHealthSummary = useCallback(async () => {
    try {
      const headers = await getClientAuthHeaders();
      const res = await fetch("/api/campus-health", { headers });
      if (res.ok) {
        const data = await res.json();
        setRawBuildings(data.buildings || []);
        setRawFloors(data.floors || []);
        setRawRooms(data.rooms || []);
        setComplaints(data.complaints || []);
        setLastUpdated(new Date());
        setLoading(false);
        return;
      }
    } catch (err) {
      console.warn("Falling back to scoped topology + own complaints:", err);
    }

    try {
      const [bSnap, fSnap, rSnap, ownSnap] = await Promise.all([
        getDocs(collection(db, "buildings")),
        getDocs(collection(db, "floors")),
        getDocs(collection(db, "rooms")),
        uid ? getDocs(query(collection(db, "complaints"), where("user_id", "==", uid))) : Promise.resolve(null),
      ]);
      setRawBuildings(bSnap.docs.map(d => ({ id: d.id, ...d.data() as any })));
      setRawFloors(fSnap.docs.map(d => ({ id: d.id, ...d.data() as any })));
      setRawRooms(rSnap.docs.map(d => ({ id: d.id, ...d.data() as any })));
      if (ownSnap) {
        setComplaints(ownSnap.docs.map(d => ({ id: d.id, ...d.data() as any })));
      }
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Failed to load campus health data:", err);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    loadHealthSummary();
  }, [loadHealthSummary]);

  // Listen to the user's own complaints so new submissions refresh health immediately
  useEffect(() => {
    if (!uid) return;
    const ownQuery = query(collection(db, "complaints"), where("user_id", "==", uid));
    let isFirst = true;
    const unsubscribe = onSnapshot(
      ownQuery,
      () => {
        if (isFirst) {
          isFirst = false;
          return;
        }
        loadHealthSummary();
      },
      (error) => {
        console.warn("Own complaints subscription notice:", error.message);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [uid, loadHealthSummary]);

  // 3. Reactive in-memory derivation of rooms and building metrics
  const processedRooms = useMemo(() => {
    return rawRooms.map(room => {
      const roomComplaints = complaints.filter(c => matchComplaintToRoom(c, room));
      const activeCount = roomComplaints.filter(c => isActiveComplaint(c.status)).length;
      const calculated_health = calculateRoomHealth(roomComplaints);

      return {
        ...room,
        complaint_count: roomComplaints.length,
        active_issue_count: activeCount,
        calculated_health
      };
    });
  }, [rawRooms, complaints]);

  const processedBuildings = useMemo(() => {
    const list = rawBuildings.map(b => {
      const bFloors = rawFloors.filter(f => f.building_id === b.id);
      const bRooms = processedRooms.filter(r => r.building_id === b.id || bFloors.some(f => f.id === r.floor_id));
      
      const bComplaints = complaints.filter(c => matchComplaintToBuilding(c, b));
      const active_issue_count = bComplaints.filter(c => isActiveComplaint(c.status)).length;
      const calculated_health = calculateHealthScore(bComplaints);

      return {
        ...b,
        active_issue_count,
        calculated_health,
        room_count: bRooms.length
      };
    });

    // Sort worst health first, secondary by active issues descending
    list.sort((a, b) => {
      if (a.calculated_health !== b.calculated_health) {
        return a.calculated_health - b.calculated_health;
      }
      return b.active_issue_count - a.active_issue_count;
    });

    return list;
  }, [rawBuildings, rawFloors, processedRooms, complaints]);

  // 4. Derive live selected building and room models
  const activeBuilding = useMemo(() => {
    if (!selectedBuildingId) return null;
    return processedBuildings.find(b => b.id === selectedBuildingId) || null;
  }, [selectedBuildingId, processedBuildings]);

  const activeRoom = useMemo(() => {
    if (!selectedRoomId) return null;
    return processedRooms.find(r => r.id === selectedRoomId) || null;
  }, [selectedRoomId, processedRooms]);

  // 5. Sidebar Live Projections: User Recent Issues & Trending
  const myIssues = useMemo(() => {
    if (!uid) return [];
    return complaints
      .filter(c => c.user_id === uid)
      .sort((a, b) => {
        const aTime = new Date(a.created_at || a.updated_at || 0).getTime();
        const bTime = new Date(b.created_at || b.updated_at || 0).getTime();
        return bTime - aTime;
      })
      .slice(0, 5)
      .map(c => {
        // Find clean room name if possible
        const matchedRoom = rawRooms.find(r => matchComplaintToRoom(c, r));
        return {
          ...c,
          room_name: matchedRoom?.name || c.room || c.room_id || 'Campus Area'
        };
      });
  }, [complaints, uid, rawRooms]);

  const trending = useMemo(() => {
    const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = complaints.filter(c => {
      const t = new Date(c.created_at || 0).getTime();
      return t >= oneWeekAgo;
    });

    // If recent week has complaints use it, otherwise fall back to active complaints distribution
    const sourcePool = recent.length > 0 ? recent : complaints.filter(c => isActiveComplaint(c.status));
    
    const catCounts: Record<string, number> = {};
    sourcePool.forEach(c => {
      const cat = c.category || 'Other';
      catCounts[cat] = (catCounts[cat] || 0) + 1;
    });

    return Object.entries(catCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, count]) => ({ category, count }));
  }, [complaints]);

  if (loading) {
    return (
      <div className="flex flex-col lg:flex-row gap-6 animate-pulse">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="h-44 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
          ))}
        </div>
        <div className="w-full lg:w-[320px] h-[600px] bg-slate-200 dark:bg-slate-800 rounded-xl shrink-0"></div>
      </div>
    );
  }

  if (processedBuildings.length === 0) {
    return (
      <div className="text-center p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 mb-2">Campus data not configured yet.</h3>
        <p className="text-slate-500">Please contact your administrator.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Subtle Live Update Indicator */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Live • {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Synchronized'}
          </span>
        </div>
        <span className="text-xs text-slate-400">
          {complaints.length} total campus records
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Main Grid of Buildings */}
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {processedBuildings.map(b => (
              <BuildingCard 
                key={b.id} 
                building={b} 
                onClick={() => setSelectedBuildingId(b.id)} 
              />
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <StudentSidebar myIssues={myIssues} trending={trending} />

        {/* Modals */}
        {activeBuilding && !activeRoom && (
          <BuildingDetailModal 
            building={activeBuilding}
            floors={rawFloors.filter(f => f.building_id === activeBuilding.id)}
            rooms={processedRooms.filter(r => {
              const rFloor = rawFloors.find(f => f.id === r.floor_id);
              return rFloor?.building_id === activeBuilding.id || r.building_id === activeBuilding.id;
            })}
            complaints={complaints}
            onClose={() => setSelectedBuildingId(null)}
            onRoomClick={(room) => setSelectedRoomId(room.id)}
          />
        )}

        {activeRoom && (
          <RoomDetailModal 
            room={activeRoom}
            building={activeBuilding || processedBuildings.find(b => {
              const f = rawFloors.find(fl => fl.id === activeRoom.floor_id);
              return b.id === f?.building_id || b.id === activeRoom.building_id;
            }) || { name: 'Campus Building' }}
            complaints={complaints.filter(c => matchComplaintToRoom(c, activeRoom))}
            onClose={() => setSelectedRoomId(null)}
          />
        )}
      </div>
    </div>
  );
}
