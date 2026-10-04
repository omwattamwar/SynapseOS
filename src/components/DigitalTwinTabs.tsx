"use client";

import { useState } from "react";
import Campus3D from "./Campus3D";
import dynamic from "next/dynamic";
import { X, Activity, Layers, DoorOpen, AlertTriangle } from "lucide-react";
import Link from "next/link";

const AdminClientMap = dynamic(() => import("../app/staff/digital-twin/AdminClientMap"), { ssr: false });

export default function DigitalTwinTabs({ buildings, floors, rooms, complaints, chronicRooms }: any) {
  const [activeTab, setActiveTab] = useState<"3D" | "2D">("3D");
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const selectedBuilding = buildings.find((b: any) => b.id === selectedBuildingId);
  
  const buildingFloors = selectedBuilding ? floors.filter((f: any) => f.building_id === selectedBuilding.id) : [];
  const floorRooms = selectedFloorId ? rooms.filter((r: any) => r.floor_id === selectedFloorId) : [];
  const roomComplaints = selectedRoomId ? complaints.filter((c: any) => c.room_id === selectedRoomId) : [];

  return (
    <div className="flex flex-col gap-4">
      {/* Tabs */}
      <div className="flex space-x-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-lg w-fit">
        <button
          onClick={() => setActiveTab("3D")}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            activeTab === "3D" 
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' 
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          3D View
        </button>
        <button
          onClick={() => setActiveTab("2D")}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            activeTab === "2D" 
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' 
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          2D Map
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden relative">
        {activeTab === "2D" ? (
          <AdminClientMap 
            buildings={buildings} 
            floors={floors} 
            rooms={rooms} 
            complaints={complaints}
            chronicRooms={chronicRooms}
          />
        ) : (
          <div className="flex h-[600px]">
            {/* 3D Canvas */}
            <div className="flex-1">
              <Campus3D 
                buildings={buildings} 
                onSelect={(b) => {
                  setSelectedBuildingId(b.id);
                  setSelectedFloorId(null);
                  setSelectedRoomId(null);
                }} 
              />
            </div>
            
            {/* Side Panel */}
            {selectedBuilding && (
              <div className="w-80 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto flex flex-col h-full shadow-xl">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center sticky top-0 bg-white dark:bg-slate-900 z-10">
                  <h3 className="font-bold text-slate-900 dark:text-white text-lg">{selectedBuilding.name}</h3>
                  <button onClick={() => setSelectedBuildingId(null)} className="text-slate-400 hover:text-slate-600">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                
                <div className="p-4 flex-1">
                  {/* Health Score */}
                  <div className="mb-6">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-sm font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <Activity className="h-4 w-4" /> Overall Health
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{Math.round(selectedBuilding.healthScore || 0)}%</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                      <div 
                        className={`h-2 rounded-full ${selectedBuilding.healthScore >= 80 ? 'bg-emerald-500' : selectedBuilding.healthScore >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                        style={{ width: `${selectedBuilding.healthScore || 0}%` }}
                      ></div>
                    </div>
                    <div className="flex justify-between items-center mt-2 text-xs">
                      <span className={`px-2 py-0.5 rounded font-bold uppercase ${
                        selectedBuilding.healthScore >= 80 
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' 
                          : selectedBuilding.healthScore >= 50 
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' 
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}>
                        {selectedBuilding.healthScore >= 80 ? 'Healthy' : selectedBuilding.healthScore >= 50 ? 'Attention' : 'Critical'}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        {selectedBuilding.active_issue_count ?? 0} active issues
                      </span>
                    </div>
                  </div>

                  {/* Floors */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase flex items-center gap-2">
                      <Layers className="h-3 w-3" /> Floors
                    </h4>
                    <div className="space-y-2">
                      {buildingFloors.map((f: any) => (
                        <div key={f.id} className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                          <button
                            onClick={() => setSelectedFloorId(selectedFloorId === f.id ? null : f.id)}
                            className="w-full p-3 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{f.name}</span>
                          </button>

                          {/* Rooms */}
                          {selectedFloorId === f.id && (
                            <div className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800/50">
                              {floorRooms.length === 0 ? (
                                <p className="text-xs text-slate-500 p-3 italic text-center">No rooms configured.</p>
                              ) : (
                                floorRooms.map((r: any) => (
                                  <div key={r.id} className="flex flex-col">
                                    <button 
                                      onClick={() => setSelectedRoomId(selectedRoomId === r.id ? null : r.id)}
                                      className="w-full p-3 flex justify-between items-center hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left transition-colors"
                                    >
                                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                        <DoorOpen className="h-3 w-3" /> {r.name}
                                      </span>
                                      <span className={`text-xs font-bold ${r.healthScore > 85 ? 'text-green-600' : r.healthScore > 60 ? 'text-yellow-600' : 'text-red-600'}`}>
                                        {Math.round(r.healthScore || 0)}%
                                      </span>
                                    </button>

                                    {/* Active Complaints */}
                                    {selectedRoomId === r.id && (
                                      <div className="bg-slate-50 dark:bg-slate-950 p-3 pl-8 space-y-2">
                                        {roomComplaints.length === 0 ? (
                                          <p className="text-xs text-slate-500 italic">No active complaints.</p>
                                        ) : (
                                          roomComplaints.map((c: any) => (
                                            <div key={c.id} className="text-xs border border-slate-200 dark:border-slate-800 rounded p-2 bg-white dark:bg-slate-900 flex justify-between items-center">
                                              <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1 truncate max-w-[120px]">
                                                <AlertTriangle className="h-3 w-3 text-amber-500 flex-shrink-0" />
                                                {c.category}
                                              </span>
                                              <span className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">{c.status}</span>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-slate-200 dark:border-slate-800">
                  <Link 
                    href="/staff/digital-twin"
                    className="w-full flex items-center justify-center bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-sm font-semibold rounded-md hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
                  >
                    View Full Details
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

