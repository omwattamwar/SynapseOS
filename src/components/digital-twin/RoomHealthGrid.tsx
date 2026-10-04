import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { getHealthStatus, getHealthColorClasses } from "@/lib/health-calculator";

export default function RoomHealthGrid({ rooms }: { rooms: any[] }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("worst_first");
  const [filterBldg, setFilterBldg] = useState("ALL");

  const buildings = Array.from(new Set(rooms.map(r => r.buildingName)));

  const filtered = rooms.filter(r => {
    if (filterBldg !== "ALL" && r.buildingName !== filterBldg) return false;
    if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "worst_first") return a.health_score - b.health_score;
    if (sort === "best_first") return b.health_score - a.health_score;
    if (sort === "most_complaints") return b.total_complaint_count - a.total_complaint_count;
    if (sort === "name") return a.name.localeCompare(b.name);
    return 0;
  });

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col h-[800px]">
      
      {/* Header Filters */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-4 items-center bg-slate-50 dark:bg-slate-900/50 rounded-t-xl">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Search rooms..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
        <select value={filterBldg} onChange={e => setFilterBldg(e.target.value)} className="w-full sm:w-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm px-3 py-2 outline-none">
          <option value="ALL">All Buildings</option>
          {buildings.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)} className="w-full sm:w-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm px-3 py-2 outline-none">
          <option value="worst_first">Worst Health First</option>
          <option value="best_first">Best Health First</option>
          <option value="most_complaints">Most Complaints</option>
          <option value="name">Name (A-Z)</option>
        </select>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50 dark:bg-slate-900">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map(room => {
            const hs = room.health_score;
            const status = getHealthStatus(hs);
            const colors = getHealthColorClasses(status);
            
            const pillMap: Record<string, string> = {
              healthy: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
              attention: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400',
              monitor: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400',
              warning: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400',
              critical: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
            };
            const pillClasses = pillMap[status] || pillMap.healthy;
            
            const displayLabel = status.charAt(0).toUpperCase() + status.slice(1);

            const d = room.delta;
            const deltaColor = d > 0 ? "text-red-600 dark:text-red-400" : d < 0 ? "text-green-600 dark:text-green-400" : "text-slate-500";
            const deltaArrow = d > 0 ? "▲ +" : d < 0 ? "▼ " : "";
            const deltaText = d === 0 ? "No change this month" : `${deltaArrow}${d} this month`;

            return (
              <Link href={`/staff/digital-twin/${room.id}`} key={room.id} className={`relative p-5 rounded-xl border transition-all hover:scale-[1.02] hover:shadow-md cursor-pointer min-h-[180px] flex flex-col justify-between ${colors.bg} ${colors.border}`}>
                
                <div>
                  {/* Row 1: Name */}
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-tight break-words">
                        {room.name}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                        {room.buildingName}
                      </div>
                    </div>
                  </div>
                  
                  {/* Row 2: Health Badge */}
                  <div className="mb-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${pillClasses}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${colors.dot}`}></span>
                      {displayLabel}
                    </span>
                  </div>
                </div>
                
                {/* Row 3: Metrics */}
                <div>
                  <div className="flex justify-between items-end mt-2 mb-2">
                    <div>
                      <div className="text-3xl font-bold text-slate-900 dark:text-slate-50">{room.active_complaint_count}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active Issues</div>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-slate-900 dark:text-slate-50">{Math.round(hs)}/100</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Health Score</div>
                    </div>
                  </div>
                  <div className={`text-[10px] font-semibold text-right ${deltaColor}`}>
                    {deltaText}
                  </div>
                </div>

              </Link>
            );
          })}
        </div>

        {sorted.length === 0 && (
          <div className="py-12 text-center text-slate-500 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl mt-4">
            No rooms match your filters.
          </div>
        )}
      </div>
    </div>
  );
}
