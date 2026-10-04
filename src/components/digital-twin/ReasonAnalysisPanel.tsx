import { AlertTriangle, TrendingUp, TrendingDown, Minus } from "lucide-react";

export default function ReasonAnalysisPanel({ stats }: { stats: any }) {
  if (!stats) return null;

  const currentMonth = new Date().getMonth();
  // Monsoon in India usually Jun-Sep (5 to 8)
  const isMonsoon = currentMonth >= 5 && currentMonth <= 8;

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col">
      <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
        <h3 className="font-bold text-lg text-slate-900 dark:text-slate-50">Reason Analysis</h3>
        <span className="text-xs font-bold px-2 py-1 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 rounded-md">This Month</span>
      </div>
      
      <div className="p-4">
        {/* Total Trends */}
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-700/50">
          <div>
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">Total Complaints</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-50">{stats.totalThisMonth}</div>
          </div>
          <div className={`flex flex-col items-end ${stats.deltaTotal > 0 ? 'text-red-600 dark:text-red-400' : stats.deltaTotal < 0 ? 'text-green-600 dark:text-green-400' : 'text-slate-500'}`}>
            <div className="flex items-center gap-1 font-bold">
              {stats.deltaTotal > 0 ? <TrendingUp className="h-4 w-4" /> : stats.deltaTotal < 0 ? <TrendingDown className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
              {Math.abs(stats.pctChange)}%
            </div>
            <div className="text-xs font-medium opacity-80">vs Last Month</div>
          </div>
        </div>

        {isMonsoon && (
          <div className="mb-6 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 p-3 rounded-lg flex gap-3 items-start">
            <AlertTriangle className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-blue-800 dark:text-blue-300">Monsoon season</p>
              <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">Expect 30% more leak complaints. Procurement delays likely.</p>
            </div>
          </div>
        )}

        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Top 5 Categories</h4>
        <div className="space-y-3">
          {stats.topCategories.map((cat: any, i: number) => (
            <div key={i} className="flex justify-between items-center">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate pr-4">{cat.name}</span>
              <div className="flex items-center gap-3 shrink-0 text-sm">
                <span className="font-bold text-slate-900 dark:text-slate-100">{cat.count}</span>
                <span className={`w-12 text-right text-xs font-semibold ${cat.delta > 0 ? 'text-red-500' : cat.delta < 0 ? 'text-green-500' : 'text-slate-400'}`}>
                  {cat.delta > 0 ? `▲ +${cat.delta}` : cat.delta < 0 ? `▼ ${cat.delta}` : '-'}
                </span>
              </div>
            </div>
          ))}
          {stats.topCategories.length === 0 && (
            <p className="text-sm text-slate-500 italic">No complaints this month.</p>
          )}
        </div>
      </div>
    </div>
  );
}
