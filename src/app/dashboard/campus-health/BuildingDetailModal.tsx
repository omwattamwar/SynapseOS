"use client";
import { X, Building2, ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { getHealthStatus, getHealthColorClasses, matchComplaintToRoom, isActiveComplaint } from "@/lib/health-calculator";

interface BuildingDetailModalProps {
  building: any;
  floors: any[];
  rooms: any[];
  complaints: any[];
  onClose: () => void;
  onRoomClick: (room: any) => void;
}

export default function BuildingDetailModal({ building, floors, rooms, complaints, onClose, onRoomClick }: BuildingDetailModalProps) {
  const [expandedFloors, setExpandedFloors] = useState<Set<string>>(new Set(floors.map(f => f.id)));

  const toggleFloor = (id: string) => {
    const next = new Set(expandedFloors);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedFloors(next);
  };

  const bFloors = [...floors].sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric: true}));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl w-full max-w-4xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-start bg-slate-50 dark:bg-slate-900/50 rounded-t-xl">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Building2 className="h-6 w-6 text-indigo-500" /> {building.name}
            </h2>
            <div className="flex items-center gap-4 mt-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                Health: <span className={building.calculated_health < 50 ? 'text-rose-600 dark:text-rose-400 font-bold' : building.calculated_health < 80 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-emerald-600 dark:text-emerald-400 font-bold'}>{Math.round(building.calculated_health)}/100</span>
              </span>
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                Active Issues: <span className="text-slate-900 dark:text-white">{building.active_issue_count}</span>
              </span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 bg-slate-200 dark:bg-slate-800 rounded-full hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
            <X className="h-5 w-5 text-slate-700 dark:text-slate-300" />
          </button>
        </div>

        {/* Floors */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {bFloors.map(floor => {
            const fRooms = rooms.filter(r => r.floor_id === floor.id);
            fRooms.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
            const isExpanded = expandedFloors.has(floor.id);

            return (
              <div key={floor.id} className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                <button 
                  onClick={() => toggleFloor(floor.id)}
                  className="w-full flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">{floor.name}</h3>
                  {isExpanded ? <ChevronDown className="h-5 w-5 text-slate-500" /> : <ChevronRight className="h-5 w-5 text-slate-500" />}
                </button>
                
                {isExpanded && (
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {fRooms.map(room => {
                      const rComps = complaints.filter(c => matchComplaintToRoom(c, room) && isActiveComplaint(c.status));
                      const active = rComps.length;
                      const hs = room.calculated_health ?? 100;
                      const status = getHealthStatus(hs);
                      const colors = getHealthColorClasses(status);
                      
                      return (
                        <div 
                          key={room.id}
                          onClick={() => onRoomClick(room)}
                          className={`p-3 border rounded-lg cursor-pointer transition-colors flex flex-col justify-between ${colors.bg} ${colors.border} hover:opacity-80`}
                        >
                          <div className="flex items-center gap-1.5 mb-2">
                            <div className={`h-2 w-2 rounded-full shrink-0 ${colors.dot}`}></div>
                            <span className={`font-semibold text-sm truncate ${colors.text}`}>{room.name}</span>
                          </div>
                          {active > 0 && (
                            <span className="text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 px-1.5 py-0.5 rounded self-start">
                              {active} {active === 1 ? 'issue' : 'issues'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {fRooms.length === 0 && (
                      <div className="col-span-full text-sm text-slate-500 italic p-2">No rooms on this floor.</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {bFloors.length === 0 && (
            <div className="text-center p-8 text-slate-500 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No floors configured for this building.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
