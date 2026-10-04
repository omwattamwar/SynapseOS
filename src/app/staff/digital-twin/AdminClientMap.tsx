"use client"

import { useState } from "react"
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { X, Search, Activity, ChevronRight, AlertTriangle, Building2, Map as MapIcon } from "lucide-react"

// Create custom icons representing health
const createIcon = (score: number, hasChronic: boolean) => {
  let color = score >= 85 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444"
  
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-map-pin">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
      <circle cx="12" cy="10" r="3"/>
      ${hasChronic ? `<circle cx="18" cy="4" r="4" fill="red" stroke="white" stroke-width="1"><animate attributeName="r" values="3;6;3" dur="2s" repeatCount="indefinite" /></circle>` : ''}
    </svg>`

  return L.divIcon({
    html: svg,
    className: "bg-transparent",
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -36]
  })
}

function MapController({ center }: { center: [number, number] }) {
  const map = useMap()
  map.setView(center, map.getZoom())
  return null
}

export default function AdminClientMap({ buildings, floors, rooms, complaints, chronicRooms }: any) {
  const defaultCenter: [number, number] = buildings.length > 0 && buildings[0].coordinates 
    ? [buildings[0].coordinates.lat, buildings[0].coordinates.lng] 
    : [18.5204, 73.8567] // Default Pune

  const [activeBuilding, setActiveBuilding] = useState<any>(null)
  const [activeFloor, setActiveFloor] = useState<any>(null)
  const [activeRoom, setActiveRoom] = useState<any>(null)
  const [mapCenter, setMapCenter] = useState<[number, number]>(defaultCenter)

  if (buildings.length === 0) {
    return (
      <div className="h-[65vh] w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-500">
        <MapIcon className="h-12 w-12 mb-4 text-slate-300" />
        <p>No campus data available. Configure buildings in Settings.</p>
      </div>
    )
  }

  // Calculate building average health based on child rooms
  const getBldgHealth = (bId: string) => {
    const bRooms = rooms.filter((r:any) => r.building_id === bId)
    if (bRooms.length === 0) return 100
    const sum = bRooms.reduce((acc: number, r:any) => acc + (r.health_score || 100), 0)
    return Math.round(sum / bRooms.length)
  }

  // Determine if a building has any chronic rooms
  const hasChronicRoom = (bId: string) => {
    return rooms.some((r:any) => r.building_id === bId && chronicRooms.includes(r.id))
  }

  return (
    <div className="relative h-[65vh] w-full flex">
      {/* Map Area */}
      <div className="flex-1 h-full z-0 relative">
        <MapContainer center={mapCenter} zoom={18} scrollWheelZoom={true} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController center={mapCenter} />
          
          {buildings.map((b: any) => {
            if (!b.coordinates) return null
            const score = getBldgHealth(b.id)
            const chronic = hasChronicRoom(b.id)
            return (
              <Marker 
                key={b.id} 
                position={[b.coordinates.lat, b.coordinates.lng]}
                icon={createIcon(score, chronic)}
                eventHandlers={{
                  click: () => {
                    setActiveBuilding(b)
                    setActiveFloor(null)
                    setActiveRoom(null)
                    setMapCenter([b.coordinates.lat, b.coordinates.lng])
                  }
                }}
              >
                <Popup className="dark:bg-slate-800">
                  <div className="font-bold text-slate-900">{b.name}</div>
                  <div className="text-sm text-slate-600">Health: {score}/100</div>
                  {chronic && <div className="text-xs text-red-600 font-bold mt-1">⚠️ Chronic Issues</div>}
                  <button 
                    onClick={() => { setActiveBuilding(b); setActiveFloor(null); setActiveRoom(null); }}
                    className="mt-2 text-indigo-600 text-xs font-semibold hover:underline"
                  >
                    View Details
                  </button>
                </Popup>
              </Marker>
            )
          })}
        </MapContainer>
        
        {/* Legend */}
        <div className="absolute bottom-6 right-6 z-[400] bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm p-4 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 pointer-events-auto">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2 uppercase tracking-wider">Health Index</h4>
          <div className="space-y-2 text-xs">
            <div className="flex items-center"><div className="w-3 h-3 rounded-full bg-emerald-500 mr-2"></div><span className="text-slate-700 dark:text-slate-300">Healthy (85-100)</span></div>
            <div className="flex items-center"><div className="w-3 h-3 rounded-full bg-amber-500 mr-2"></div><span className="text-slate-700 dark:text-slate-300">Monitor (60-84)</span></div>
            <div className="flex items-center"><div className="w-3 h-3 rounded-full bg-red-500 mr-2"></div><span className="text-slate-700 dark:text-slate-300">Degraded (0-59)</span></div>
            <div className="flex items-center mt-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div className="relative w-3 h-3 mr-2 flex justify-center items-center">
                <div className="absolute w-3 h-3 rounded-full bg-red-500 animate-ping"></div>
                <div className="relative w-1.5 h-1.5 rounded-full bg-red-600"></div>
              </div>
              <span className="text-red-700 dark:text-red-400 font-bold">Chronic Issue</span>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-over Panel */}
      <div className={`
        absolute top-0 right-0 h-full w-80 bg-white dark:bg-slate-800 shadow-2xl border-l border-slate-200 dark:border-slate-700 z-[500] 
        transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden
        ${activeBuilding ? 'translate-x-0' : 'translate-x-full'}
      `}>
        {activeBuilding && (
          <>
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-start bg-indigo-50 dark:bg-indigo-900/20">
              <div>
                <h3 className="font-bold text-lg text-indigo-900 dark:text-indigo-100">{activeBuilding.name}</h3>
                <div className="flex items-center mt-1">
                  <Activity className="h-4 w-4 mr-1 text-indigo-500" />
                  <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">Health: {getBldgHealth(activeBuilding.id)}/100</span>
                </div>
              </div>
              <button onClick={() => setActiveBuilding(null)} className="p-1 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-full text-indigo-500">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              
              {!activeFloor && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Floors</h4>
                  <div className="space-y-2">
                    {floors.filter((f:any) => f.building_id === activeBuilding.id).map((f:any) => (
                      <button 
                        key={f.id} 
                        onClick={() => setActiveFloor(f)}
                        className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                      >
                        <span className="font-medium text-slate-900 dark:text-white">{f.name}</span>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeFloor && !activeRoom && (
                <div>
                  <button onClick={() => setActiveFloor(null)} className="text-xs text-indigo-600 hover:underline mb-4 inline-flex items-center">
                    &larr; Back to Floors
                  </button>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">{activeFloor.name} - Rooms</h4>
                  <div className="space-y-2">
                    {rooms.filter((r:any) => r.floor_id === activeFloor.id).map((r:any) => {
                      const isChronic = chronicRooms.includes(r.id)
                      const rComplaints = complaints.filter((c:any) => c.room_id === r.id)
                      
                      return (
                        <button 
                          key={r.id} 
                          onClick={() => setActiveRoom(r)}
                          className={`w-full text-left p-3 rounded border transition-colors ${isChronic ? 'bg-red-50 border-red-200 dark:bg-red-900/10 dark:border-red-900/50' : 'bg-white border-slate-200 hover:border-indigo-300 dark:bg-slate-800 dark:border-slate-700 dark:hover:border-indigo-700'}`}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-bold text-slate-900 dark:text-white">{r.name}</span>
                            <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${r.health_score >= 85 ? 'bg-emerald-100 text-emerald-700' : r.health_score >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                              {r.health_score || 100}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {rComplaints.length > 0 && <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-1.5 rounded">{rComplaints.length} active issue(s)</span>}
                            {isChronic && <span className="text-[10px] bg-red-100 text-red-700 px-1.5 rounded font-bold uppercase flex items-center"><AlertTriangle className="w-3 h-3 mr-1"/> Chronic</span>}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {activeRoom && (
                <div>
                  <button onClick={() => setActiveRoom(null)} className="text-xs text-indigo-600 hover:underline mb-4 inline-flex items-center">
                    &larr; Back to Rooms
                  </button>
                  
                  <div className="mb-6">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">{activeRoom.name}</h2>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold px-2 py-1 rounded ${activeRoom.health_score >= 85 ? 'bg-emerald-100 text-emerald-700' : activeRoom.health_score >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                        Health: {activeRoom.health_score || 100}
                      </span>
                      {chronicRooms.includes(activeRoom.id) && (
                        <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded font-bold uppercase flex items-center">
                          <AlertTriangle className="w-3 h-3 mr-1"/> Chronic Issue
                        </span>
                      )}
                    </div>
                  </div>

                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 border-b border-slate-200 dark:border-slate-700 pb-2">Active Complaints</h4>
                  {complaints.filter((c:any) => c.room_id === activeRoom.id).length === 0 ? (
                    <p className="text-sm text-slate-500 italic">No active complaints.</p>
                  ) : (
                    <div className="space-y-3">
                      {complaints.filter((c:any) => c.room_id === activeRoom.id).map((c:any) => (
                        <div key={c.id} className="bg-slate-50 dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-700 text-sm">
                          <div className="font-semibold text-slate-900 dark:text-white">{c.category}</div>
                          <div className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-1">{c.status}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  {/* Mock Asset List for UI Completeness */}
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-6 mb-3 border-b border-slate-200 dark:border-slate-700 pb-2">Tracked Assets</h4>
                  <ul className="text-sm text-slate-600 dark:text-slate-400 space-y-2 list-disc pl-4">
                    <li>HVAC Unit (Installed 2021)</li>
                    <li>Projector System</li>
                    <li>Network Switch Port 4</li>
                  </ul>
                </div>
              )}
              
            </div>
          </>
        )}
      </div>

    </div>
  )
}

