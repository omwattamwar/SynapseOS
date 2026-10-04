"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { MapPin, TrendingUp, Info } from "lucide-react";

interface StudentSidebarProps {
  myIssues: any[];
  trending: any[];
}

const QUICK_TIPS = [
  "Spotted an issue? Report it in 30 seconds.",
  "Your report helps keep the campus safe.",
  "Include photos with your complaints to get them resolved faster.",
  "Check a room's health before booking it."
];

export default function StudentSidebar({ myIssues, trending }: StudentSidebarProps) {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex(i => (i + 1) % QUICK_TIPS.length);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="w-full space-y-4 flex flex-col sticky top-4">
      
      {/* Section A: My Recent Issues */}
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[350px]">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-between items-center">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-50">My Recent Issues: ({myIssues.length})</h3>
        </div>
        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800/50 p-2">
          {myIssues.map(c => (
            <Link href={`/dashboard/complaints/${c.id}`} key={c.id} className="block p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg transition-colors">
              <div className="flex items-center gap-2 text-xs mb-1">
                <span className="font-semibold text-slate-900 dark:text-slate-200">{c.room_name || c.room || 'Unknown Room'}</span>
                <span className="text-slate-400">&middot;</span>
                <span className="text-slate-600 dark:text-slate-400 truncate flex-1">{c.category}</span>
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{c.status}</span>
              </div>
            </Link>
          ))}
          {myIssues.length === 0 && (
            <div className="text-center p-6 text-slate-500 text-sm">
              <MapPin className="h-6 w-6 mx-auto mb-2 opacity-50" />
              You haven't reported anything yet.
            </div>
          )}
        </div>
      </div>

      {/* Section B: Trending This Week */}
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-50">Trending on Campus</h3>
        </div>
        <div className="p-4 space-y-4">
          {trending.map((t, idx) => (
            <div key={idx} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <TrendingUp className={`h-4 w-4 ${idx === 0 ? 'text-red-500' : 'text-yellow-500'}`} />
              <span className="font-semibold">{t.category}</span>
              <span className="text-slate-500">up {t.count} reports</span>
            </div>
          ))}
          {trending.length === 0 && <p className="text-sm text-slate-500 text-center">No trending issues this week.</p>}
        </div>
      </div>

      {/* Section C: Quick Tip */}
      <div className="bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 p-4 rounded-xl shadow-sm text-indigo-900 dark:text-indigo-200 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2 font-bold text-sm">
          <Info className="h-4 w-4" /> Quick Tip
        </div>
        <p className="text-sm min-h-[40px] leading-relaxed transition-opacity">
          {QUICK_TIPS[tipIndex]}
        </p>
      </div>

    </div>
  );
}
