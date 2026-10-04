"use client";

import { useState } from "react";

type Building = {
  id: string;
  name: string;
  healthScore: number;
  floors: number;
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
      <svg width="100%" height="100%" viewBox="-400 -200 800 600" className="drop-shadow-2xl">
        <g transform="translate(0, 100)">
          {buildings.map((b, i) => {
            const row = Math.floor(i / cols);
            const col = i % cols;
            
            // Base isometric position
            const x = (col - row) * tileW * 1.5;
            const y = (col + row) * tileH * 1.5;
            
            // Height based on floors
            const z = Math.max((b.floors || 1) * 25, 40);

            // Color scheme based on health
            let topColor = "#4ade80";
            let leftColor = "#22c55e";
            let rightColor = "#16a34a";
            
            if (b.healthScore < 60) {
              topColor = "#f87171";
              leftColor = "#ef4444";
              rightColor = "#dc2626";
            } else if (b.healthScore < 85) {
              topColor = "#fde047";
              leftColor = "#eab308";
              rightColor = "#ca8a04";
            }

            return (
              <g 
                key={b.id} 
                className="cursor-pointer hover:opacity-80 transition-opacity"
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
                  fill="rgba(0,0,0,0.15)"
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

                {/* Building Label */}
                <text 
                  x={x} 
                  y={y - z - tileH*2 - 10} 
                  textAnchor="middle" 
                  fill="currentColor"
                  className="text-[10px] font-bold text-slate-700 dark:text-slate-300 pointer-events-none"
                >
                  {b.name}
                </text>
                <text 
                  x={x} 
                  y={y - z - tileH*2 + 5} 
                  textAnchor="middle" 
                  fill="currentColor"
                  className="text-[9px] font-bold text-white drop-shadow-md pointer-events-none"
                >
                  {Math.round(b.healthScore)}%
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

