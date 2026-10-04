"use client";
import { Building2, GraduationCap, Library, Coffee, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { getHealthStatus, getHealthColorClasses, getHealthDisplayLabel } from "@/lib/health-calculator";

interface BuildingCardProps {
  building: any;
  onClick: () => void;
}

export default function BuildingCard({ building, onClick }: BuildingCardProps) {
  const hs = building.calculated_health ?? 100;
  
  const status = getHealthStatus(hs);
  const colors = getHealthColorClasses(status);
  const displayLabel = getHealthDisplayLabel(status);

  // Pick an icon based on name
  const name = (building.name || "").toLowerCase();
  let Icon = Building2;
  if (name.includes("academic") || name.includes("instr") || name.includes("school")) Icon = GraduationCap;
  else if (name.includes("library") || name.includes("admin")) Icon = Library;
  else if (name.includes("canteen") || name.includes("amenit") || name.includes("food")) Icon = Coffee;

  const displayHealth = Math.round(hs);

  return (
    <div 
      onClick={onClick}
      className={`relative rounded-xl border p-5 hover:scale-[1.02] hover:shadow-md transition-all cursor-pointer min-h-[180px] flex flex-col justify-between ${colors.bg} ${colors.border}`}
    >
      <div>
        {/* Row 1: Name + Info */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <Icon className="w-4 h-4 mt-1 text-slate-500 shrink-0" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-tight break-words">
              {building.name}
            </h3>
          </div>
          <div onClick={(e) => e.stopPropagation()}>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <div className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-help">
                    <Info className="h-4 w-4 shrink-0" />
                  </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs p-3">
                  <p className="font-semibold mb-1">Health score thresholds:</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    <li><strong className="text-emerald-600">80–100: Healthy</strong> (Stable infrastructure)</li>
                    <li><strong className="text-amber-600">50–79: Attention</strong> (Moderate issues)</li>
                    <li><strong className="text-rose-600">0–49: Critical</strong> (Urgent attention required)</li>
                    <li>Building score = average of all rooms</li>
                  </ul>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>

        {/* Row 2: Health Badge */}
        <div className="mb-4">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${colors.badgeBg}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${colors.dot}`}></span>
            {displayLabel}
          </span>
        </div>
      </div>

      {/* Row 3: Metrics */}
      <div className="flex justify-between items-end mt-4">
        <div>
          <div className={`text-3xl font-bold ${colors.activeText}`}>
            {building.active_issue_count}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Active Issues</div>
        </div>
        <div className="text-right">
          <div className={`text-3xl font-bold ${colors.scoreText}`}>
            {displayHealth}/100
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Health Score</div>
        </div>
      </div>
    </div>
  );
}
