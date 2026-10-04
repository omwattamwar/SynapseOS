"use client"

import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { Icon } from "leaflet"

export default function Map({ buildings = [] }: { buildings?: any[] }) {
  // Fix marker icon issue in Next.js
  const customIcon = new Icon({
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41],
  })

  // Explicitly typing center as a tuple
  const center: [number, number] = [18.5204, 73.8567]

  return (
    <MapContainer center={center} zoom={15} style={{ height: "100%", width: "100%", borderRadius: "0.5rem", zIndex: 0 }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {buildings.map((b) => (
        <Marker key={b.id} position={[b.lat || 18.5204, b.lng || 73.8567] as [number, number]} icon={customIcon}>
          <Popup>
            <div className="text-sm font-semibold">{b.name}</div>
            <div className="text-xs text-slate-500">Health: {b.health_score || 100}%</div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  )
}

