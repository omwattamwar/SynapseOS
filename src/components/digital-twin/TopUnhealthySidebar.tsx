export default function TopUnhealthySidebar({ rooms }: { rooms: any[] }) {
  const top10 = [...rooms]
    .sort((a, b) => a.health_score - b.health_score)
    .slice(0, 10);

  if (top10.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
        <h3 className="font-bold text-lg text-slate-900 dark:text-slate-50 mb-4">Top 10 Unhealthy Rooms</h3>
        <p className="text-slate-500 text-sm italic">No rooms to display. Complaints will appear here once submitted.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[600px]">
      <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
        <h3 className="font-bold text-lg text-slate-900 dark:text-slate-50">Top 10 Unhealthy Rooms</h3>
      </div>
      <div className="overflow-y-auto flex-1 p-2">
        {top10.map((room, idx) => (
          <div key={room.id} className="flex gap-3 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg transition-colors border-b border-transparent dark:border-slate-700/50 last:border-0">
            <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5
              ${idx < 3 ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}
            `}>
              {idx + 1}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-start">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">{room.name} <span className="text-slate-500 font-normal ml-1">({room.buildingName})</span></div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex justify-between">
                <span>Primary: {room.primary_category} ({room.category_breakdown[room.primary_category] || 0})</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">{room.active_complaint_count} issues</span>
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden flex">
                <div 
                  className={`h-full rounded-full ${room.health_score < 40 ? 'bg-red-500' : room.health_score < 60 ? 'bg-yellow-500' : 'bg-green-500'}`} 
                  style={{ width: `${Math.max(5, 100 - room.health_score)}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
