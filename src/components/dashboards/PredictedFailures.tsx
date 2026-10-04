"use client";

import { useState, useEffect } from "react";
import { Sparkles, ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";

export default function PredictedFailures() {
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const res = await fetch('/api/predictive-maintenance');
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Failed to fetch");
        }
        const data = await res.json();
        setRooms(data.rooms || []);
      } catch (err: any) {
        setError(err.message || "Unable to fetch data. Please try again.");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 mb-8">
        <p className="text-red-600 dark:text-red-400 text-sm font-medium">{error}</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden mb-8">
      <div className="border-b border-slate-200 dark:border-slate-700 p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-purple-500" />
          🔮 Predicted Failures (Next 30 Days)
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Rooms with high risk of infrastructure failure based on historical patterns.
        </p>
      </div>

      {loading ? (
        <div className="p-12 text-center flex flex-col items-center">
          <Loader2 className="h-8 w-8 animate-spin text-purple-500 mb-4" />
          <p className="text-sm text-slate-500">Analyzing historical patterns...</p>
        </div>
      ) : rooms.length === 0 ? (
        <div className="p-8 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
          ✅ No predicted failures in the next 30 days.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {rooms.map((room) => (
            <li key={room.roomId} className="flex flex-col">
              <div 
                className="p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer"
                onClick={() => setExpandedId(expandedId === room.roomId ? null : room.roomId)}
              >
                <div className="w-1/3">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{room.roomNumber}</div>
                  <div className="text-xs text-slate-500">{room.buildingName}</div>
                </div>
                
                <div className="w-1/3 flex items-center gap-2">
                  <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2">
                    <div 
                      className={`h-2 rounded-full ${room.riskScore > 80 ? 'bg-red-500' : 'bg-yellow-500'}`} 
                      style={{ width: `${room.riskScore}%` }}
                    ></div>
                  </div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-8">{Math.round(room.riskScore)}%</span>
                </div>

                <div className="w-1/3 text-right">
                  <Link 
                    href={`/staff/complaints/new?roomId=${room.roomId}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-800 dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 px-3 py-1.5 rounded transition-colors"
                  >
                    Schedule Inspection <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </div>
              </div>

              {expandedId === room.roomId && (
                <div className="bg-slate-50 dark:bg-slate-900/50 px-6 py-4 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Risk Factors:</h4>
                  <ul className="list-disc pl-5 space-y-1">
                    {room.reasons.map((reason: string, idx: number) => (
                      <li key={idx} className="text-sm text-slate-600 dark:text-slate-400">{reason}</li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

