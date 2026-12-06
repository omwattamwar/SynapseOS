"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";
import { getClientAuthHeaders } from "@/lib/client-auth";
import { 
  calculateRoomHealth, 
  calculateBuildingHealth, 
  matchComplaintToRoom, 
  matchComplaintToBuilding, 
  isActiveComplaint, 
  getHealthStatus, 
  getHealthColorClasses 
} from "@/lib/health-calculator";

// Dynamically import map to avoid SSR window issues
const MapComponent = dynamic(() => import("./MapComponent"), { 
  ssr: false,
  loading: () => (
    <div className="w-full h-[70vh] bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center border border-slate-200 dark:border-slate-700 animate-pulse">
      <span className="text-slate-400 font-medium">Loading Map...</span>
    </div>
  )
});

interface CampusMapClientProps {
  uid: string;
}

const BUILDING_COORDS: Record<string, [number, number]> = {
  "Main Academic Building": [18.4644, 73.8675],
  "Instrumentation Engineering Building": [18.4631, 73.8690],
  "Library & Administration Block": [18.4620, 73.8678],
  "Amenities & Student Center": [18.4648, 73.8695]
};

export default function CampusMapClient({ uid }: CampusMapClientProps) {
  const [loading, setLoading] = useState(true);
  const [buildings, setBuildings] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [floors, setFloors] = useState<any[]>([]);
  
  const [selectedBuilding, setSelectedBuilding] = useState<any>(null);

  useEffect(() => {
    async function load() {
      try {
        let rawBldgs: any[] = [];
        let rawFloors: any[] = [];
        let rawRooms: any[] = [];
        let complaints: any[] = [];

        const headers = await getClientAuthHeaders();
        const apiRes = await fetch("/api/campus-health", { headers }).catch(() => null);
        if (apiRes && apiRes.ok) {
          const data = await apiRes.json();
          rawBldgs = data.buildings || [];
          rawFloors = data.floors || [];
          rawRooms = data.rooms || [];
          complaints = data.complaints || [];
        } else {
          const [bSnap, fSnap, rSnap, ownSnap] = await Promise.all([
            getDocs(collection(db, "buildings")),
            getDocs(collection(db, "floors")),
            getDocs(collection(db, "rooms")),
            uid ? getDocs(query(collection(db, "complaints"), where("user_id", "==", uid))) : Promise.resolve(null),
          ]);
          rawBldgs = bSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
          rawFloors = fSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
          rawRooms = rSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
          complaints = ownSnap ? ownSnap.docs.map(d => ({ id: d.id, ...d.data() as any })) : [];
        }

        const pRooms = rawRooms.map(r => {
          const rComps = complaints.filter(c => matchComplaintToRoom(c, r));
          return { ...r, calculated_health: calculateRoomHealth(rComps) };
        });

        const pBldgs = rawBldgs.map(b => {
          const bFloors = rawFloors.filter(f => f.building_id === b.id);
          const bRooms = pRooms.filter(r => bFloors.some(f => f.id === r.floor_id) || r.building_id === b.id);
          
          const bComps = complaints.filter(c => matchComplaintToBuilding(c, b));
          const active_issue_count = bComps.filter(c => isActiveComplaint(c.status)).length;
          
          const calculated_health = calculateBuildingHealth(bRooms);

          const coords = BUILDING_COORDS[b.name] || [18.4634, 73.8682]; // fallback to center

          return { ...b, active_issue_count, calculated_health, coords };
        });

        setBuildings(pBldgs);
        setRooms(pRooms);
        setFloors(rawFloors);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    }
    load();
  }, [uid]);

  if (loading) {
    return (
      <div className="flex flex-col lg:flex-row gap-6 animate-pulse">
        <div className="w-full lg:w-3/4 h-[70vh] bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
        <div className="w-full lg:w-1/4 h-[70vh] bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
      </div>
    );
  }

  if (buildings.length === 0) {
    return (
      <div className="flex flex-col lg:flex-row gap-6 relative">
        <div className="w-full lg:w-3/4">
          <MapComponent buildings={[]} onSelectBuilding={() => {}} />
        </div>
        <div className="w-full lg:w-1/4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 flex flex-col justify-center items-center text-center h-[70vh]">
          <div className="bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 p-4 rounded-xl mb-4">
            Building data not configured. Please contact your administrator.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      
      {/* Map Side (75%) */}
      <div className="w-full lg:w-3/4">
        <div className="rounded-xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <MapComponent 
            buildings={buildings} 
            selectedId={selectedBuilding?.id}
            onSelectBuilding={(id) => {
              const b = buildings.find(x => x.id === id);
              if (b) setSelectedBuilding(b);
            }} 
          />
        </div>
      </div>

      {/* Side Panel (25%) */}
      <div className="w-full lg:w-1/4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm flex flex-col h-[70vh] overflow-hidden">
        {!selectedBuilding ? (
          <div className="p-8 text-center text-slate-500 h-full flex flex-col items-center justify-center">
            <svg className="w-12 h-12 text-slate-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" /></svg>
            <p>Click on a building marker on the map to see details.</p>
          </div>
        ) : (() => {
          const status = getHealthStatus(selectedBuilding.calculated_health);
          const colors = getHealthColorClasses(status);
          
          const bFloors = floors.filter(f => f.building_id === selectedBuilding.id);
          bFloors.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric: true}));

          return (
            <>
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{selectedBuilding.name}</h2>
                <div className="flex items-center gap-3">
                  <div className={`px-2 py-1 rounded text-xs font-bold flex items-center gap-1.5 ${colors.bg} ${colors.text} ${colors.border} border`}>
                    <div className={`h-1.5 w-1.5 rounded-full ${colors.dot}`}></div>
                    {selectedBuilding.calculated_health}/100
                  </div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {selectedBuilding.active_issue_count} Active Issues
                  </div>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">Floors & Rooms</h3>
                {bFloors.map(f => {
                  const fRooms = rooms.filter(r => r.floor_id === f.id || (r.building_id === selectedBuilding.id && !r.floor_id));
                  fRooms.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
                  
                  return (
                    <div key={f.id} className="mb-4">
                      <div className="font-semibold text-sm text-slate-700 dark:text-slate-300 mb-2">{f.name}</div>
                      <div className="grid grid-cols-2 gap-2">
                        {fRooms.map(r => {
                          const hs = r.calculated_health ?? 100;
                          const rStatus = getHealthStatus(hs);
                          const rColors = getHealthColorClasses(rStatus);
                          
                          return (
                            <div key={r.id} className={`p-2 border rounded-md text-xs font-medium flex items-center gap-1.5 ${rColors.bg} ${rColors.border} ${rColors.text}`}>
                              <div className={`h-1.5 w-1.5 rounded-full shrink-0 ${rColors.dot}`}></div>
                              <span className="truncate">{r.name}</span>
                            </div>
                          );
                        })}
                        {fRooms.length === 0 && <div className="col-span-2 text-xs text-slate-400 italic">No rooms listed</div>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <a 
                  href={`/dashboard/campus-health?building=${selectedBuilding.id}`}
                  className="block w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-center font-bold text-sm rounded-lg transition-colors shadow-sm"
                >
                  View Full Health Details
                </a>
              </div>
            </>
          );
        })()}
      </div>

    </div>
  );
}
