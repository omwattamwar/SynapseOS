"use client";
import Link from "next/link";
import { X, MapPin } from "lucide-react";
import { getHealthStatus, getHealthColorClasses, isActiveComplaint } from "@/lib/health-calculator";

interface RoomDetailModalProps {
  room: any;
  building: any;
  complaints: any[];
  onClose: () => void;
}

export default function RoomDetailModal({ room, building, complaints, onClose }: RoomDetailModalProps) {
  const hs = room.calculated_health ?? 100;
  const status = getHealthStatus(hs);
  const colors = getHealthColorClasses(status);
  
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-start bg-slate-50 dark:bg-slate-900/50 rounded-t-xl">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-indigo-500" /> {room.name}
            </h2>
            <p className="text-sm text-slate-500 mt-1">{building.name}</p>
          </div>
          <button onClick={onClose} className="p-2 bg-slate-200 dark:bg-slate-800 rounded-full hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors">
            <X className="h-4 w-4 text-slate-700 dark:text-slate-300" />
          </button>
        </div>
        
        {/* Stats */}
        <div className="p-6 flex gap-4 border-b border-slate-100 dark:border-slate-800">
          <div className={`flex-1 p-4 rounded-lg border text-center ${colors.bg} ${colors.border}`}>
            <div className={`text-xs font-semibold uppercase mb-1 ${colors.text}`}>Health Score</div>
            <div className={`text-2xl font-bold ${colors.text}`}>
              {Math.round(hs)}
            </div>
          </div>
          <div className="flex-1 bg-white dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase mb-1">Active Issues</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {complaints.filter(c => isActiveComplaint(c.status)).length}
            </div>
          </div>
        </div>

        {/* Complaints List */}
        <div className="p-6 overflow-y-auto flex-1">
          <h3 className="font-bold text-slate-900 dark:text-slate-50 mb-3 text-sm">Complaint History</h3>
          <div className="space-y-2">
            {complaints.map(c => (
              <div key={c.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 flex justify-between items-center gap-3">
                <div className="truncate">
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-200 truncate">{c.category}</h4>
                  <div className="text-xs text-slate-500">{c.created_at ? new Date(c.created_at).toLocaleDateString() : 'Unknown date'}</div>
                </div>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                  {c.status}
                </span>
              </div>
            ))}
            {complaints.length === 0 && (
              <div className="text-center p-6 text-slate-500 text-sm border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                No complaints recorded for this room.
              </div>
            )}
          </div>
        </div>

        {/* Action */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 rounded-b-xl">
          <Link href={`/dashboard/raise-complaint?roomId=${room.id}&buildingId=${building.id}`} className="block w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-center text-sm transition-colors shadow-sm">
            Report an issue here
          </Link>
        </div>

      </div>
    </div>
  );
}
