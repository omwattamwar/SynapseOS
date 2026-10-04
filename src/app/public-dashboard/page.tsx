"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Loader2, TrendingUp, CheckCircle, Clock, ShieldCheck, AlertTriangle } from "lucide-react";
import Link from "next/link";

interface Stats {
  totalComplaints: number;
  resolutionRate: number;
  avgResolutionHours: number;
  campusHealthScore: number;
  complaintsByBuilding: Array<{ building: string; count: number }>;
  topCategories: Array<{ category: string; count: number }>;
}

export default function PublicDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch('/api/public-stats');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load public stats");
        setStats(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 selection:bg-blue-200 dark:selection:bg-blue-900">
      
      {/* Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white font-bold text-xl">S</div>
            <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">SynapseOS</span>
          </div>
          <Link href="/login" className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white">
            Log in &rarr;
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-12 space-y-12">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-2">SynapseOS Public Dashboard</h1>
          <p className="text-lg text-slate-600 dark:text-slate-400">Live transparency on campus infrastructure health.</p>
        </div>

        {error && (
          <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg p-6 flex items-center gap-4">
            <AlertTriangle className="h-6 w-6 text-red-500" />
            <p className="text-red-700 dark:text-red-300 font-medium">Failed to load live data: {error}</p>
          </div>
        )}

        {loading && !error && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="h-10 w-10 animate-spin mb-4 text-blue-500" />
            <p>Aggregating live campus statistics...</p>
          </div>
        )}

        {stats && (
          <>
            {/* KPI ROW */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
                <div className="flex items-center gap-3 mb-4">
                  <div className="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 p-2 rounded-lg"><TrendingUp className="h-5 w-5" /></div>
                  <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm">Total Complaints</h3>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{stats.totalComplaints}</div>
                <p className="text-xs text-slate-500 mt-2">All-time issues reported</p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
                <div className="flex items-center gap-3 mb-4">
                  <div className="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400 p-2 rounded-lg"><CheckCircle className="h-5 w-5" /></div>
                  <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm">Resolution Rate</h3>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{stats.resolutionRate}%</div>
                <p className="text-xs text-slate-500 mt-2">Of total issues resolved globally</p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
                <div className="flex items-center gap-3 mb-4">
                  <div className="bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400 p-2 rounded-lg"><Clock className="h-5 w-5" /></div>
                  <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm">Avg Resolution Time</h3>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{stats.avgResolutionHours}h</div>
                <p className="text-xs text-slate-500 mt-2">From submission to completion</p>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
                <div className="flex items-center gap-3 mb-4">
                  <div className="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400 p-2 rounded-lg"><ShieldCheck className="h-5 w-5" /></div>
                  <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm">Campus Health Score</h3>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white">{stats.campusHealthScore}%</div>
                <p className="text-xs text-slate-500 mt-2">Aggregated room condition score</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* COMPLAINTS BY BUILDING BAR CHART (Simplified) */}
              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
                <h3 className="font-bold text-slate-900 dark:text-white text-lg mb-6">Complaints by Building</h3>
                <div className="space-y-4">
                  {stats.complaintsByBuilding.slice(0, 6).map((b, idx) => {
                    const max = Math.max(...stats.complaintsByBuilding.map(x => x.count)) || 1;
                    const percent = Math.round((b.count / max) * 100);
                    return (
                      <div key={idx}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="font-medium text-slate-700 dark:text-slate-300">{b.building}</span>
                          <span className="text-slate-500 font-semibold">{b.count}</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                          <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${percent}%` }}></div>
                        </div>
                      </div>
                    );
                  })}
                  {stats.complaintsByBuilding.length === 0 && <p className="text-sm text-slate-500">No data available.</p>}
                </div>
              </div>

              {/* TOP CATEGORIES */}
              <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
                <h3 className="font-bold text-slate-900 dark:text-white text-lg mb-6">Top Categories</h3>
                <ul className="space-y-4">
                  {stats.topCategories.map((c, idx) => (
                    <li key={idx} className="flex justify-between items-center p-4 border border-slate-100 dark:border-slate-800 rounded-lg hover:border-slate-200 dark:hover:border-slate-700 transition-colors">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{c.category}</span>
                      <span className="text-sm bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full text-slate-600 dark:text-slate-300 font-medium">{c.count} complaints</span>
                    </li>
                  ))}
                  {stats.topCategories.length === 0 && <p className="text-sm text-slate-500">No data available.</p>}
                </ul>
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-12 py-8">
        <div className="container mx-auto px-4 text-center">
          <p className="text-sm text-slate-500">
            This data is updated in real-time. Personal information is never exposed. <br/>
            &copy; {new Date().getFullYear()} SynapseOS.
          </p>
        </div>
      </footer>
    </div>
  );
}

