"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import RoomQRCode from "@/components/RoomQRCode";
import { PageHeader } from "@/components/layout/PageHeader";
import { Loader2, Printer, Globe, Wifi } from "lucide-react";

export default function QRCodesPage() {
  const [buildings, setBuildings] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [customBaseUrl, setCustomBaseUrl] = useState("");

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCustomBaseUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    async function fetchData() {
      try {
        const bSnap = await getDocs(collection(db, 'buildings'));
        const rSnap = await getDocs(collection(db, 'rooms'));
        
        const bData = bSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
        const rData = rSnap.docs.map(d => ({ id: d.id, ...d.data() as any }));
        
        setBuildings(bData);
        setRooms(rData);
        if (bData.length > 0) setSelectedBuildingId(bData[0].id);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const filteredRooms = rooms.filter(r => r.building_id === selectedBuildingId);
  const selectedBuilding = buildings.find(b => b.id === selectedBuildingId);

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      <PageHeader 
        title="Asset QR Codes" 
        subtitle="Generate and print QR codes for rooms. Scanning a code pre-fills the complaint location."
      />

      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-end gap-4 bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden">
        <div className="w-full md:w-1/3">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Filter by Building</label>
          <select 
            value={selectedBuildingId} 
            onChange={(e) => setSelectedBuildingId(e.target.value)}
            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            {buildings.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        {/* Base URL / LAN IP override input for mobile scanning */}
        <div className="w-full md:w-1/2">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
            <Wifi className="h-4 w-4 text-indigo-500" />
            <span>Mobile Access URL (LAN IP / Host)</span>
          </label>
          <div className="relative">
            <input
              type="text"
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder="e.g. http://192.168.1.100:3000"
              className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Replace <code className="text-indigo-600 font-semibold">localhost</code> with your PC's LAN IP so phone cameras scanning QR connect directly.
          </p>
        </div>
        
        <div className="flex-shrink-0">
          <button 
            onClick={() => window.print()}
            className="flex items-center justify-center gap-2 px-6 py-2 bg-slate-800 dark:bg-slate-700 text-white rounded-md hover:bg-slate-700 transition-colors w-full"
          >
            <Printer className="h-4 w-4" /> Print All
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
        {filteredRooms.map(room => (
          <RoomQRCode 
            key={room.id}
            roomId={room.id}
            roomNumber={room.name || room.room_number || "Unknown"}
            buildingName={selectedBuilding?.name || "Unknown Building"}
            baseUrl={customBaseUrl}
          />
        ))}
      </div>
      
      {filteredRooms.length === 0 && (
        <div className="text-center py-12 text-slate-500">
          No rooms found in this building.
        </div>
      )}
    </div>
  );
}
