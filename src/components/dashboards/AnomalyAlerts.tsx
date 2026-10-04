"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, TrendingUp, CheckCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { Anomaly } from "@/lib/anomaly-detector";

export default function AnomalyAlerts() {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchAnomalies() {
      try {
        const res = await fetch('/api/detect-anomalies');
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Failed to fetch");
        }
        const data = await res.json();
        setAnomalies(data.anomalies || []);
      } catch (e: any) {
        setError(e.message || "Failed to load anomaly data");
      } finally {
        setLoading(false);
      }
    }
    fetchAnomalies();
  }, []);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 p-6 flex items-center gap-4 mb-8">
        <Loader2 className="h-5 w-5 text-indigo-500 animate-spin" />
        <p className="text-sm text-slate-500">Detecting volume anomalies...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 rounded-lg p-6 mb-8 flex items-center gap-3">
        <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
        <p className="text-sm text-red-700 dark:text-red-400 font-medium">Alert System Error: {error}</p>
      </div>
    );
  }

  if (anomalies.length === 0) {
    return (
      <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-900/50 rounded-lg p-6 mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            ✅ No anomalies detected. Complaint volume is normal.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-8 space-y-3">
      {anomalies.map((a, idx) => {
        const isSevere = a.severity === 'severe';
        const isModerate = a.severity === 'moderate';
        
        const bgColor = isSevere ? 'bg-red-50 dark:bg-red-900/20' : isModerate ? 'bg-orange-50 dark:bg-orange-900/20' : 'bg-amber-50 dark:bg-amber-900/20';
        const borderColor = isSevere ? 'border-red-200 dark:border-red-900/50' : isModerate ? 'border-orange-200 dark:border-orange-900/50' : 'border-amber-200 dark:border-amber-900/50';
        const textColor = isSevere ? 'text-red-800 dark:text-red-300' : isModerate ? 'text-orange-800 dark:text-orange-300' : 'text-amber-800 dark:text-amber-300';
        const iconColor = isSevere ? 'text-red-600 dark:text-red-400' : isModerate ? 'text-orange-600 dark:text-orange-400' : 'text-amber-600 dark:text-amber-400';
        
        return (
          <div key={idx} className={`${bgColor} ${borderColor} border rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm`}>
            <div className="flex items-start sm:items-center gap-3">
              <div className={`mt-0.5 sm:mt-0 ${iconColor}`}>
                {isSevere ? <AlertTriangle className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
              </div>
              <div>
                <p className={`text-sm font-semibold ${textColor}`}>
                  {isSevere ? '🔴' : '⚠️'} {a.type === 'category' ? `${a.name} complaints` : `${a.name} issues`} spiked {a.multiplier}× this week
                </p>
                <p className={`text-xs mt-1 ${textColor} opacity-80`}>
                  {a.recentCount} recorded in the last 7 days vs {a.weeklyAverage} weekly average.
                </p>
              </div>
            </div>
            
            <Link 
              href={`/staff/complaints?filter=${encodeURIComponent(a.name)}`}
              className={`text-xs font-bold px-3 py-1.5 rounded-md transition-colors whitespace-nowrap self-start sm:self-center bg-white/50 dark:bg-black/20 hover:bg-white dark:hover:bg-black/40 ${textColor} border ${borderColor}`}
            >
              View Complaints
            </Link>
          </div>
        );
      })}
    </div>
  );
}

