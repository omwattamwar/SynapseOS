"use client";

import { useMemo } from "react";
import { Building2, AlertTriangle, CheckCircle, Clock, ShieldAlert, Activity, BarChart3, ShieldCheck, MapPin } from "lucide-react";
import { matchComplaintToBuilding } from "@/lib/health-calculator";

export default function CampusIntelligenceDashboard({ buildings, rooms, complaints }: { buildings: any[], rooms: any[], complaints: any[] }) {
  
  const campusIntel = useMemo(() => {
    // 1. Process Complaints Temporally and Categorically
    const now = new Date();
    const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();

    let thisMonthComps = 0;
    let lastMonthComps = 0;

    const catStats: Record<string, { total: number, active: number, resolved: number, recurring: number, reopened: number }> = {};
    const evStats: Record<string, number> = {
      'SUFFICIENT': 0, 'PARTIALLY_SUFFICIENT': 0, 'INSUFFICIENT': 0, 'CONFLICTING': 0, 'UNKNOWN': 0
    };

    complaints.forEach(c => {
      const cTime = c.created_at ? new Date(c.created_at).getTime() : 0;
      if (cTime >= startOfThisMonth) thisMonthComps++;
      else if (cTime >= startOfLastMonth && cTime < startOfThisMonth) lastMonthComps++;

      const cat = c.category || 'Other';
      if (!catStats[cat]) catStats[cat] = { total: 0, active: 0, resolved: 0, recurring: 0, reopened: 0 };
      
      catStats[cat].total++;
      const status = (c.status || '').toLowerCase();
      if (['open', 'assigned', 'in_progress', 'escalated'].includes(status)) {
        catStats[cat].active++;
      } else if (['resolved', 'verified', 'closed', 'completed'].includes(status)) {
        catStats[cat].resolved++;
      }

      const rec = c.state_reconciliation?.state;
      if (rec === 'RECURRING_ISSUE') catStats[cat].recurring++;
      if (rec === 'REOPENED_ISSUE') catStats[cat].reopened++;

      // Latest active complaint evidence status is aggregated
      // Actually we just aggregate the evidence status of *all* complaints to get a distribution
      const ev = c.uncertainty_assessment?.status || 'UNKNOWN';
      if (evStats[ev] !== undefined) evStats[ev]++;
      else evStats['UNKNOWN']++;
    });

    // 2. Process Buildings
    const bldgIntel = buildings.map(b => {
      const bRooms = rooms.filter(r => r.building_id === b.id);
      const bComps = complaints.filter(c => matchComplaintToBuilding(c, b));

      let activeCount = 0;
      let openCount = 0;
      let resolvedCount = 0;
      let recurringCount = 0;
      let reopenedCount = 0;
      
      const bCatBreakdown: Record<string, number> = {};
      const bEvStats: Record<string, number> = {};
      const bInfraStats: Record<string, number> = {};

      bComps.forEach(c => {
        const status = (c.status || '').toLowerCase();
        if (['open', 'assigned', 'in_progress', 'escalated'].includes(status)) {
          activeCount++;
          if (status === 'open') openCount++;
        } else if (['resolved', 'verified', 'closed', 'completed'].includes(status)) {
          resolvedCount++;
        }

        const rec = c.state_reconciliation?.state;
        if (rec === 'RECURRING_ISSUE') recurringCount++;
        if (rec === 'REOPENED_ISSUE') reopenedCount++;

        const cat = c.category || 'Other';
        bCatBreakdown[cat] = (bCatBreakdown[cat] || 0) + 1;
        
        const ev = c.uncertainty_assessment?.status || 'UNKNOWN';
        bEvStats[ev] = (bEvStats[ev] || 0) + 1;
      });

      let primaryCat = 'None';
      let maxCat = 0;
      Object.entries(bCatBreakdown).forEach(([k, v]) => {
        if (v > maxCat) {
          maxCat = v;
          primaryCat = k;
        }
      });

      // Building Infrastructure State logic
      let infrastructure_state = 'HEALTHY';
      if (activeCount > 0) infrastructure_state = 'ACTIVE_ISSUE';
      if (activeCount > 0 && reopenedCount > 0) infrastructure_state = 'REOPENED_ISSUE';
      if (activeCount > 0 && recurringCount > 0) infrastructure_state = 'RECURRING_ISSUE';

      bRooms.forEach(r => {
        const rState = r.infrastructure_state || 'HEALTHY';
        bInfraStats[rState] = (bInfraStats[rState] || 0) + 1;
      });

      // Digital Twin Infrastructure Health = Average of Room Health Scores
      const validRoomHealths = bRooms.map(r => r.health_score).filter(s => s !== undefined && s !== null);
      const health_score_summary = validRoomHealths.length > 0 
        ? Math.round(validRoomHealths.reduce((a, b) => a + b, 0) / validRoomHealths.length) 
        : 100;

      const affectedRooms = bRooms.filter(r => r.infrastructure_state !== 'HEALTHY').length;

      return {
        id: b.id,
        name: b.name,
        total_complaints: bComps.length,
        active_complaints: activeCount,
        open_complaints: openCount,
        resolved_complaints: resolvedCount,
        recurring_issues: recurringCount,
        reopened_issues: reopenedCount,
        affected_rooms: affectedRooms,
        total_rooms: bRooms.length,
        primary_issue_category: primaryCat,
        category_breakdown: bCatBreakdown,
        evidence_status_distribution: bEvStats,
        infrastructure_state_distribution: bInfraStats,
        infrastructure_state,
        health_score_summary,
        last_updated: bComps.length > 0 ? new Date(Math.max(...bComps.map(c => new Date(c.updated_at || c.created_at || 0).getTime()))).toISOString() : 'UNKNOWN'
      };
    });

    // 3. Hotspots
    // Defined as: High active complaints OR recurring OR poor health
    const hotspots = [...bldgIntel]
      .filter(b => b.active_complaints >= 3 || b.recurring_issues > 0 || b.health_score_summary <= 60)
      .sort((a, b) => b.active_complaints - a.active_complaints);

    return {
      temporal: { thisMonth: thisMonthComps, lastMonth: lastMonthComps, delta: thisMonthComps - lastMonthComps },
      catStats,
      evStats,
      buildings: bldgIntel,
      hotspots
    };
  }, [buildings, rooms, complaints]);

  if (buildings.length === 0) {
    return <div className="p-8 text-center text-slate-500">No campus buildings available.</div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      
      {/* 1. Campus Overview / Temporal Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2"><Activity className="h-4 w-4"/> Reported Trend</div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white">{campusIntel.temporal.thisMonth}</div>
          <div className={`text-xs mt-1 font-medium ${campusIntel.temporal.delta > 0 ? 'text-red-500' : 'text-green-500'}`}>
            {campusIntel.temporal.delta > 0 ? '+' : ''}{campusIntel.temporal.delta} from last month
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-6 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2"><Building2 className="h-4 w-4"/> Campus Buildings</div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white">{buildings.length}</div>
        </div>
        <div className="bg-indigo-50 dark:bg-indigo-900/20 p-6 rounded-xl border border-indigo-200 dark:border-indigo-800/30 shadow-sm">
          <div className="text-sm font-semibold text-indigo-700 dark:text-indigo-400 mb-1 flex items-center gap-2"><ShieldAlert className="h-4 w-4"/> Total Active Complaints</div>
          <div className="text-3xl font-bold text-indigo-900 dark:text-indigo-100">
            {campusIntel.buildings.reduce((sum, b) => sum + b.active_complaints, 0)}
          </div>
        </div>
        <div className="bg-amber-50 dark:bg-amber-900/20 p-6 rounded-xl border border-amber-200 dark:border-amber-800/30 shadow-sm">
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-400 mb-1 flex items-center gap-2"><AlertTriangle className="h-4 w-4"/> Total Recurring Issues</div>
          <div className="text-3xl font-bold text-amber-900 dark:text-amber-100">
            {campusIntel.buildings.reduce((sum, b) => sum + b.recurring_issues, 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Building Cards */}
        <div className="lg:col-span-2 space-y-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-5 w-5 text-indigo-500"/> Building Infrastructure Intelligence
          </h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {campusIntel.buildings.map(b => (
              <div key={b.id} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
                <div className={`h-2 w-full ${b.infrastructure_state === 'HEALTHY' ? 'bg-green-500' : b.infrastructure_state === 'RECURRING_ISSUE' ? 'bg-amber-500' : 'bg-red-500'}`}></div>
                <div className="p-5 flex-1">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white">{b.name}</h3>
                      <div className="text-xs text-slate-500 font-medium tracking-wide mt-1">
                        STATE: <span className={b.infrastructure_state === 'HEALTHY' ? 'text-green-600' : 'text-red-600'}>{b.infrastructure_state.replace('_', ' ')}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-slate-900 dark:text-white">{b.health_score_summary}</div>
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Digital Twin Health</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-4 text-center">
                    <div className="bg-slate-50 dark:bg-slate-900/50 p-2 rounded">
                      <div className="text-lg font-bold text-slate-900 dark:text-white">{b.active_complaints}</div>
                      <div className="text-[10px] text-slate-500 font-semibold uppercase">Active</div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900/50 p-2 rounded">
                      <div className="text-lg font-bold text-slate-900 dark:text-white">{b.recurring_issues}</div>
                      <div className="text-[10px] text-slate-500 font-semibold uppercase">Recurring</div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900/50 p-2 rounded">
                      <div className="text-lg font-bold text-slate-900 dark:text-white">{b.reopened_issues}</div>
                      <div className="text-[10px] text-slate-500 font-semibold uppercase">Reopened</div>
                    </div>
                  </div>

                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-700/50">
                      <span>Affected Rooms</span>
                      <span className="font-medium text-slate-900 dark:text-white">{b.affected_rooms} / {b.total_rooms}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-700/50">
                      <span>Primary Category</span>
                      <span className="font-medium text-slate-900 dark:text-white truncate max-w-[120px]">{b.primary_issue_category}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Hotspots & Analytics */}
        <div className="space-y-6">
          
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-rose-500"/> Reported Infrastructure Hotspots
            </h3>
            {campusIntel.hotspots.length > 0 ? (
              <div className="space-y-3">
                {campusIntel.hotspots.map((h, idx) => (
                  <div key={idx} className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-lg border border-rose-100 dark:border-rose-900/30">
                    <div className="font-semibold text-rose-900 dark:text-rose-200 text-sm">{h.name}</div>
                    <div className="text-xs text-rose-700 dark:text-rose-400 mt-1">
                      {h.active_complaints} active complaints • {h.recurring_issues} recurring
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-500 flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500"/> No severe hotspots reported.
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500"/> Evidence Quality Distribution
            </h3>
            <div className="space-y-2 text-sm">
              {Object.entries(campusIntel.evStats).filter(([k,v]) => v > 0).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3">
                  <div className="w-32 text-xs font-semibold text-slate-600 dark:text-slate-400 truncate">
                    {k.replace('_', ' ')}
                  </div>
                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className={`h-full ${k === 'SUFFICIENT' ? 'bg-emerald-500' : k === 'INSUFFICIENT' ? 'bg-rose-500' : k === 'CONFLICTING' ? 'bg-amber-500' : 'bg-indigo-500'}`} style={{ width: `${Math.max(2, (v / complaints.length) * 100)}%` }}></div>
                  </div>
                  <div className="w-8 text-right font-bold text-slate-900 dark:text-white">{v}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
            <h3 className="font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-500"/> Category Intelligence
            </h3>
            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
              {Object.entries(campusIntel.catStats)
                .sort((a, b) => b[1].total - a[1].total)
                .map(([cat, stats]) => (
                <div key={cat} className="text-sm">
                  <div className="flex justify-between font-medium text-slate-800 dark:text-slate-200 mb-1">
                    <span className="truncate pr-2">{cat}</span>
                    <span>{stats.total}</span>
                  </div>
                  <div className="flex text-[10px] text-slate-500 gap-3">
                    <span className={stats.active > 0 ? "text-rose-500 font-semibold" : ""}>{stats.active} Active</span>
                    <span>{stats.recurring} Recurring</span>
                    <span className="text-emerald-600">{stats.resolved} Resolved</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
