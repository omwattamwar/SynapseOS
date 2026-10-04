"use client";

import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Tooltip, ZoomControl } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "next-themes";
import { getHealthStatus, getHealthColorClasses } from "@/lib/health-calculator";

// We create custom colored circle icons for the markers based on health score
function getColoredIcon(score: number) {
  const status = getHealthStatus(score);
  const colorMap: Record<string, string> = {
    healthy: '#22c55e', // green-500
    attention: '#eab308', // yellow-500
    monitor: '#eab308', // yellow-500
    warning: '#f97316', // orange-500
    critical: '#ef4444', // red-500
    degraded: '#7f1d1d'
  };
  const color = colorMap[status] || colorMap.healthy;

  return L.divIcon({
    className: "custom-div-icon",
    html: `
      <div style="
        background-color: ${color};
        width: 16px;
        height: 16px;
        border-radius: 50%;
        border: 3px solid white;
        box-shadow: 0 2px 4px rgba(0,0,0,0.4);
      "></div>
    `,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

interface MapComponentProps {
  buildings: any[];
  selectedId?: string;
  onSelectBuilding: (id: string) => void;
}

export default function MapComponent({ buildings, selectedId, onSelectBuilding }: MapComponentProps) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null; // Avoid hydration mismatch

  const isDark = theme === "dark";
  const tileUrl = isDark 
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

  const attribution = isDark
    ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  return (
    <div className="w-full h-[70vh]">
      <MapContainer 
        center={[18.4634, 73.8682]} 
        zoom={17} 
        zoomControl={false}
        className="w-full h-full z-0"
      >
        <ZoomControl position="topright" />
        
        <TileLayer
          key={theme || 'light'} // Forces re-render of tiles when theme changes
          url={tileUrl}
          attribution={attribution}
        />

        {buildings.map(b => (
          <Marker 
            key={b.id}
            position={b.coords}
            icon={getColoredIcon(b.calculated_health)}
            eventHandlers={{
              click: () => onSelectBuilding(b.id)
            }}
          >
            <Tooltip 
              direction="top" 
              offset={[0, -10]} 
              opacity={1}
              permanent
              className="bg-white text-slate-900 border-0 shadow-md font-bold px-2 py-1 rounded text-xs"
            >
              {b.name}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
