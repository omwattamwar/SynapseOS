"use client";

import { useState } from "react";

type Building = {
  id: string;
  name: string;
  healthScore?: number;
  health_score?: number;
  floors?: number;
  active_issue_count?: number;
  maintenance_state?: string;
  status_label?: string;
};

// Pure SVG Isometric component
export default function Campus3D({ buildings, onSelect }: { buildings: Building[], onSelect: (b: Building) => void }) {
  if (!buildings || buildings.length === 0) {
    return (
      <div className="w-full h-[600px] flex items-center justify-center bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
        <p className="text-slate-500 dark:text-slate-400 font-medium">No campus data available. Add buildings in Settings.</p>
      </div>
    );
  }

  // Calculate layout
  const cols = Math.ceil(Math.sqrt(buildings.length));
  const tileW = 120;
  const tileH = 60;
  
  return (
    <div className="w-full h-[600px] bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden relative cursor-move">
      <svg width="100%" height="100%" viewBox="-420 -220 840 640" className="drop-shadow-2xl">
        <g transform="translate(0, 110)">
          {buildings.map((b, i) => {
            const row = Math.floor(i / cols);
            const col = i % cols;
            
            // Base isometric position
            const x = (col - row) * tileW * 1.55;
            const y = (col + row) * tileH * 1.55;
            
            // Height based on floors
            const z = Math.max((b.floors || 1) * 28, 48);

            const score = typeof b.healthScore === 'number' 
              ? b.healthScore 
              : (typeof b.health_score === 'number' ? b.health_score : 100);

            // Canonical Color scheme based on health:
            // 80–100: GREEN (HEALTHY)
            // 50–79:  YELLOW (ATTENTION)
            // 0–49:   RED (CRITICAL)
            let topColor = "#4ade80";
            let leftColor = "#22c55e";
            let rightColor = "#16a34a";
            let badgeBg = "#ecfdf5";
            let badgeBorder = "#10b981";
            let badgeText = "#047857";
            let statusLabel = b.status_label || "HEALTHY";
            
            if (score < 50) {
              topColor = "#f87171";
              leftColor = "#ef4444";
              rightColor = "#dc2626";
              badgeBg = "#fff1f2";
              badgeBorder = "#f43f5e";
              badgeText = "#be123c";
              statusLabel = b.status_label || "CRITICAL";
            } else if (score < 80) {
              topColor = "#fde047";
              leftColor = "#eab308";
              rightColor = "#ca8a04";
              badgeBg = "#fffbeb";
              badgeBorder = "#f59e0b";
              badgeText = "#b45309";
              statusLabel = b.status_label || "ATTENTION";
            }

            const activeIssues = b.active_issue_count ?? 0;
            const maintenanceState = b.maintenance_state;
            const maintenanceLabel = 
              maintenanceState === "UNDER_MAINTENANCE" ? "🔧 Maintenance" :
              maintenanceState === "AWAITING_VERIFICATION" ? "🔍 Verifying" :
              activeIssues > 0 ? `${activeIssues} Issues` : "Optimal";

            return (
              <g 
                key={b.id} 
                className="cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => onSelect(b)}
              >
                {/* Shadow */}
                <polygon 
                  points={`
                    ${x},${y+10} 
                    ${x+tileW},${y-tileH+10} 
                    ${x},${y-tileH*2+10} 
                    ${x-tileW},${y-tileH+10}
                  `} 
                  fill="rgba(0,0,0,0.18)"
                />

                {/* Left Face */}
                <polygon 
                  points={`
                    ${x-tileW},${y-tileH-z} 
                    ${x},${y-z} 
                    ${x},${y} 
                    ${x-tileW},${y-tileH}
                  `} 
                  fill={leftColor}
                  stroke={leftColor}
                  strokeWidth="1"
                />

                {/* Right Face */}
                <polygon 
                  points={`
                    ${x},${y-z} 
                    ${x+tileW},${y-tileH-z} 
                    ${x+tileW},${y-tileH} 
                    ${x},${y}
                  `} 
                  fill={rightColor}
                  stroke={rightColor}
                  strokeWidth="1"
                />

                {/* Top Face */}
                <polygon 
                  points={`
                    ${x},${y-tileH*2-z} 
                    ${x+tileW},${y-tileH-z} 
                    ${x},${y-z} 
                    ${x-tileW},${y-tileH-z}
                  `} 
                  fill={topColor}
                  stroke={topColor}
                  strokeWidth="1"
                />

                {/* Floating Status Badge Pill */}
                <g transform={`translate(${x}, ${y - z - tileH*2 - 32})`}>
                  <rect 
                    x="-38" 
                    y="-11" 
                    width="76" 
                    height="17" 
                    rx="8.5" 
                    fill={badgeBg} 
                    stroke={badgeBorder} 
                    strokeWidth="1.2"
                  />
                  <text 
                    x="0" 
                    y="1.5" 
                    textAnchor="middle" 
                    fill={badgeText} 
                    className="text-[9px] font-black tracking-wider uppercase pointer-events-none"
                  >
                    {statusLabel}
                  </text>
                </g>

                {/* Building Name */}
                <text 
                  x={x} 
                  y={y - z - tileH*2 - 12} 
                  textAnchor="middle" 
                  fill="currentColor"
                  className="text-[11px] font-bold text-slate-800 dark:text-slate-100 pointer-events-none drop-shadow-sm"
                >
                  {b.name}
                </text>

                {/* Subtitle: Issue Count & Maintenance Status */}
                <text 
                  x={x} 
                  y={y - z - tileH*2 + 1} 
                  textAnchor="middle" 
                  fill="currentColor"
                  className="text-[9px] font-semibold text-slate-600 dark:text-slate-300 pointer-events-none"
                >
                  {maintenanceLabel}
                </text>

                {/* Center Health Percentage on Roof */}
                <text 
                  x={x} 
                  y={y - z - tileH + 4} 
                  textAnchor="middle" 
                  fill="white"
                  className="text-[12px] font-black drop-shadow-md pointer-events-none"
                >
                  {Math.round(score)}%
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
