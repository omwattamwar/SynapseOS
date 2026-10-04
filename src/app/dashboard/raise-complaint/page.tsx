"use client"

import { useState, useRef } from "react"
import { db } from "@/lib/firebase"
import { collection } from "firebase/firestore"
import { submitComplaint } from "./actions"
import { UploadCloud, CheckCircle, Image as ImageIcon, X, Loader2, ArrowRight, Mic, AlertTriangle } from "lucide-react"
import { storage, auth } from "@/lib/firebase"
import { ref, uploadBytes, getDownloadURL } from "firebase/storage"
import Link from "next/link"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import campusData from "@/data/campus_data.json"

const CATEGORIES = [
  { id: "Wall Damage", icon: "🧱", desc: "Cracks, peeling paint, structural" },
  { id: "Pipe Leakage", icon: "💧", desc: "Plumbing, leaks, water pressure" },
  { id: "Electrical Fault", icon: "⚡", desc: "Sparks, short circuits, sockets" },
  { id: "Furniture Damage", icon: "🪑", desc: "Broken desks, chairs, boards" },
  { id: "Ceiling Leak", icon: "قف", desc: "Roof drips, dampness" },
  { id: "Fan/AC Issue", icon: "❄️", desc: "Cooling, ventilation, noise" },
  { id: "Light Not Working", icon: "💡", desc: "Flickering, dead bulbs" },
  { id: "Lab PC Issue", icon: "💻", desc: "Hardware, networking, software" },
  { id: "Wi-Fi Problem", icon: "📶", desc: "Dead zones, no internet" },
  { id: "Other", icon: "❓", desc: "Anything else not listed" },
]

import { PageHeader } from "@/components/layout/PageHeader"
import { VoiceComplaintRecorder } from "@/components/VoiceComplaintRecorder"
import ConversationalReport from "@/components/ConversationalReport"
import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

export default function RaiseComplaint() {
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<'form' | 'speak' | 'chat'>('form')
  const [qrPrefilled, setQrPrefilled] = useState(false);

  // Form State
  const [category, setCategory] = useState<string>("")
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>("")
  const [selectedLocationType, setSelectedLocationType] = useState<string>("")
  const [selectedRoom, setSelectedRoom] = useState<string>("")
  const [description, setDescription] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  
  // UI State
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState<{ text: string, type: 'success' | 'urgent' } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successData, setSuccessData] = useState<any>(null)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const locationSectionRef = useRef<HTMLDivElement>(null)
  const micButtonRef = useRef<HTMLButtonElement>(null)

  // Cascading logic derivations
  const selectedBuilding = campusData.buildings.find(b => b.id === selectedBuildingId)
  const availableTypes = selectedBuilding?.types || []
  const selectedTypeData = availableTypes.find(t => t.type === selectedLocationType)
  const availableRooms = selectedTypeData?.rooms || []

  useEffect(() => {
    const roomId = searchParams.get('roomId');
    if (roomId) {
      // Since roomId typically matches the room name in JSON, let's search it
      for (const building of campusData.buildings) {
        for (const type of building.types) {
          if (type.rooms.includes(roomId)) {
            setSelectedBuildingId(building.id);
            setSelectedLocationType(type.type);
            setSelectedRoom(roomId);
            setQrPrefilled(true);
            return;
          }
        }
      }
    }
  }, [searchParams]);

  const handleVoiceApply = (data: { category: string, description: string, severity: string, urgentKeywords: string[] }) => {
    setCategory(data.category)
    setDescription(data.description)
    setIsVoiceModalOpen(false)
    
    // Check safety words
    const safetyWords = ["fire", "sparking", "electric shock", "flooding"]
    const hasUrgent = data.urgentKeywords.some(kw => safetyWords.some(sw => kw.toLowerCase().includes(sw)))
    
    if (hasUrgent) {
      setToastMessage({ text: "⚠️ Safety concern detected. This complaint will be auto-escalated.", type: 'urgent' })
    } else {
      setToastMessage({ text: "Voice input applied. Please confirm the location and submit.", type: 'success' })
    }
    
    setTimeout(() => setToastMessage(null), 6000)
    
    setTimeout(() => {
      locationSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
  }

  const handleBuildingChange = (val: string) => {
    setSelectedBuildingId(val)
    setSelectedLocationType("")
    setSelectedRoom("")
  }

  const handleTypeChange = (val: string) => {
    setSelectedLocationType(val)
    setSelectedRoom("")
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      if (f.size > 5 * 1024 * 1024) {
        setError("File size must be less than 5MB")
        return
      }
      setFile(f)
      const reader = new FileReader()
      reader.onloadend = () => setPreview(reader.result as string)
      reader.readAsDataURL(f)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    
    if (!category) return setError("Please select a category.")
    if (!selectedBuildingId || !selectedLocationType || !selectedRoom) return setError("Please fully specify the location.")
    if (category === "Other" && description.trim().length < 10) return setError("Please provide a detailed description for 'Other'.")

    setLoading(true)
    try {
      const fullRoomIdentifier = `${selectedBuilding?.name} - ${selectedLocationType} - ${selectedRoom}`;
      
      const formData = new FormData()
      formData.append("category", category)
      formData.append("buildingId", selectedBuildingId)
      formData.append("floorId", selectedLocationType)
      formData.append("roomId", fullRoomIdentifier)
      formData.append("description", description)
      if (file) {
        formData.append("file", file)
        
        try {
          const user = auth.currentUser;
          if (user) {
            const timestamp = Date.now();
            const ext = file.name.split('.').pop();
            const filename = `${timestamp}_${Math.random().toString(36).substring(7)}.${ext}`;
            const storageRef = ref(storage, `complaints/${user.uid}/${filename}`);
            const snapshot = await uploadBytes(storageRef, file);
            const downloadUrl = await getDownloadURL(snapshot.ref);
            formData.append("imageUrl", downloadUrl);
          }
        } catch (uploadError: any) {
          console.error("Client image upload failed:", uploadError);
          // Fallback: Compress image and convert to Base64 to save in Firestore since Storage is failing
          const base64Url = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 800;
                const MAX_HEIGHT = 800;
                let width = img.width;
                let height = img.height;
                if (width > height) {
                  if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
                } else {
                  if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.6));
              };
              img.src = e.target?.result as string;
            };
            reader.readAsDataURL(file);
          });
          formData.append("imageUrl", base64Url);
        }
      }

      const res = await submitComplaint(formData)
      if (res.success) {
        setSuccessData(res)
      } else {
        console.error("Submission response error:", res.error);
        if (res.error && res.error.includes("Rate limit")) {
          setError(res.error);
        } else {
          setError("We could not submit your complaint. Please try again in a moment.");
        }
      }
    } catch (err: any) {
      console.error("Submission caught error:", err);
      setError("We could not submit your complaint. Please try again in a moment.")
    }
    setLoading(false)
  }

  if (successData) {
    return (
      <div className="max-w-3xl mx-auto mt-12 bg-white dark:bg-slate-800 p-8 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50 mb-6">
          <CheckCircle className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Complaint Submitted Successfully</h2>
        <p className="text-slate-500 dark:text-slate-400 mb-8">Your Complaint ID: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{successData.complaintId}</span></p>
        
        {successData.warning && (
          <div className="mb-8 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/50 rounded-lg text-amber-800 dark:text-amber-400 font-medium">
            {successData.warning}
          </div>
        )}

        <div className="text-left bg-slate-50 dark:bg-slate-900 rounded-lg p-6 mb-8 border border-slate-100 dark:border-slate-800">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4 flex items-center"><ArrowRight className="h-4 w-4 mr-2 text-blue-500" /> AI Analysis Summary</h3>
          <ul className="space-y-3 text-sm">
            <li><strong className="text-slate-700 dark:text-slate-300">Detected Object:</strong> {successData.ai.detected_object}</li>
            <li><strong className="text-slate-700 dark:text-slate-300">Severity:</strong> {successData.ai.severity_score}/10</li>
            <li><strong className="text-slate-700 dark:text-slate-300">Reasoning:</strong> {successData.ai.reasoning_text}</li>
            <li><strong className="text-slate-700 dark:text-slate-300">Expected Resolution By:</strong> {successData.ai.sla_deadline}</li>
          </ul>
        </div>
        
        <div className="flex gap-4 justify-center">
          <Link href={`/dashboard/complaints/${successData.complaintId}`} className="rounded-md bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors">
            Track Complaint
          </Link>
          <button onClick={() => { setSuccessData(null); setCategory(""); setDescription(""); setFile(null); setPreview(null); }} className="rounded-md bg-white dark:bg-slate-800 px-6 py-2.5 text-sm font-semibold text-slate-900 dark:text-white ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
            Raise Another
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-32">
      <PageHeader 
        title="Raise a Complaint" 
        subtitle="Report an issue on campus. AI will automatically analyze the details and route it to the right department." 
      />

      {/* Tabs */}
      <div className="flex space-x-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-lg w-fit mx-auto md:mx-0">
        <button onClick={() => setActiveTab('form')} className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'form' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}>
          Use Form
        </button>
        <button onClick={() => { setActiveTab('speak'); setIsVoiceModalOpen(true); }} className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'speak' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}>
          Speak
        </button>
        <button onClick={() => setActiveTab('chat')} className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors flex items-center gap-2 ${activeTab === 'chat' ? 'bg-purple-600 text-white shadow-sm' : 'text-purple-600 hover:text-purple-700 dark:text-purple-400 dark:hover:text-purple-300'}`}>
          Chat with AI
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-4 right-4 z-50 animate-in fade-in slide-in-from-top-4 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 border ${
          toastMessage.type === 'urgent' 
            ? 'bg-red-50 dark:bg-red-900/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            : 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
        }`}>
          {toastMessage.type === 'urgent' ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle className="h-5 w-5" />}
          <p className="text-sm font-medium">{toastMessage.text}</p>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75 transition-opacity">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <VoiceComplaintRecorder 
        isOpen={isVoiceModalOpen}
        onApply={handleVoiceApply}
        onCancel={() => setIsVoiceModalOpen(false)}
        triggerRef={micButtonRef}
      />

      {activeTab === 'chat' ? (
        <ConversationalReport />
      ) : (
        <>
          <form onSubmit={handleSubmit} className="space-y-10 bg-white dark:bg-slate-800 p-8 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
        
        {/* STEP 1: CATEGORY */}
        <div>
          <h3 className="text-base font-semibold leading-7 text-slate-900 dark:text-white mb-4">1. What kind of issue is this?</h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {CATEGORIES.map((cat) => (
              <div 
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`relative flex flex-col items-center justify-center p-4 rounded-lg border-2 cursor-pointer transition-all text-center
                  ${category === cat.id 
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-900/20 dark:border-blue-500' 
                    : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700'
                  }`}
              >
                {category === cat.id && <div className="absolute top-2 right-2"><CheckCircle className="h-4 w-4 text-blue-600 dark:text-blue-500" /></div>}
                <span className="text-2xl mb-2">{cat.icon}</span>
                <span className="text-xs font-semibold text-slate-900 dark:text-white mb-1">{cat.id}</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{cat.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* STEP 2: LOCATION */}
        <div ref={locationSectionRef}>
          <div className="flex items-center gap-3 mb-4">
            <h3 className="text-base font-semibold leading-7 text-slate-900 dark:text-white">2. Where is it located?</h3>
            {qrPrefilled && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                📍 Location pre-filled from QR code. Please verify.
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {/* Building Select */}
            <div>
              <label className="block text-sm font-medium leading-6 text-slate-900 dark:text-white mb-2">1. Select Building</label>
              <Select value={selectedBuildingId} onValueChange={handleBuildingChange}>
                <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50">
                  <SelectValue placeholder="Select building..." />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                  {campusData.buildings.map(b => (
                    <SelectItem key={b.id} value={b.id} className="text-slate-900 dark:text-slate-50 focus:bg-slate-100 dark:focus:bg-slate-800">{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Location Type Select */}
            <div>
              <label className="block text-sm font-medium leading-6 text-slate-900 dark:text-white mb-2">2. Location Type</label>
              <Select value={selectedLocationType} onValueChange={handleTypeChange} disabled={!selectedBuildingId}>
                <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50 disabled:opacity-50">
                  <SelectValue placeholder="Select type..." />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                  {availableTypes.map(t => (
                    <SelectItem key={t.type} value={t.type} className="text-slate-900 dark:text-slate-50 focus:bg-slate-100 dark:focus:bg-slate-800">{t.type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Specific Room Select */}
            <div>
              <label className="block text-sm font-medium leading-6 text-slate-900 dark:text-white mb-2">3. Specific Room</label>
              <Select value={selectedRoom} onValueChange={setSelectedRoom} disabled={!selectedLocationType}>
                <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-50 disabled:opacity-50">
                  <SelectValue placeholder="Select room..." />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                  {availableRooms.map(r => (
                    <SelectItem key={r} value={r} className="text-slate-900 dark:text-slate-50 focus:bg-slate-100 dark:focus:bg-slate-800">{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          {/* Location Preview Text */}
          <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900 rounded-md border border-slate-100 dark:border-slate-800 min-h-[44px] flex items-center">
            {selectedBuildingId && selectedLocationType && selectedRoom ? (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Selected Location: <span className="text-blue-600 dark:text-blue-400">{selectedBuilding?.name} &rarr; {selectedLocationType} &rarr; {selectedRoom}</span>
              </p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 italic">
                Please complete all 3 steps above to confirm the location.
              </p>
            )}
          </div>
        </div>

        {/* STEP 3: DESCRIPTION */}
        <div>
          <h3 className="text-base font-semibold leading-7 text-slate-900 dark:text-white mb-4">3. Description {category === 'Other' && <span className="text-red-500">*</span>}</h3>
          <div className="relative">
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              placeholder="Describe the issue in your own words. Include details like when it started, how severe it is, and any safety concerns."
              className="block w-full rounded-md border-0 py-2.5 px-3 pr-12 text-slate-900 dark:text-white dark:bg-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-blue-600 sm:text-sm sm:leading-6"
            />
            
            <button
              type="button"
              ref={micButtonRef}
              onClick={() => setIsVoiceModalOpen(true)}
              title="Speak instead of typing"
              className="absolute top-2 right-2 h-8 w-8 flex items-center justify-center rounded-full bg-blue-600 hover:bg-blue-700 text-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 focus:ring-offset-white dark:focus:ring-offset-slate-900"
            >
              <Mic className="h-4 w-4" />
            </button>

            <div className="absolute bottom-3 right-3 text-xs text-slate-400">
              {description.length}/500
            </div>
          </div>
        </div>

        {/* STEP 4: PHOTO UPLOAD */}
        <div>
          <h3 className="text-base font-semibold leading-7 text-slate-900 dark:text-white mb-4">4. Upload Photo (Optional but recommended)</h3>
          
          {!preview ? (
            <div onClick={() => fileInputRef.current?.click()} className="mt-2 flex justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-6 py-10 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <div className="text-center">
                <ImageIcon className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                <div className="mt-4 flex text-sm leading-6 text-slate-600 dark:text-slate-400 justify-center">
                  <span className="relative cursor-pointer rounded-md font-semibold text-blue-600 focus-within:outline-none focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2 hover:text-blue-500 dark:text-blue-400">
                    <span>Upload a file</span>
                    <input ref={fileInputRef} type="file" className="sr-only" accept="image/png, image/jpeg" onChange={handleFile} />
                  </span>
                  <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-xs leading-5 text-slate-500">PNG, JPG up to 5MB</p>
              </div>
            </div>
          ) : (
            <div className="relative mt-2 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 inline-block">
              <img src={preview} alt="Preview" className="max-h-64 object-contain" />
              <button 
                type="button" 
                onClick={() => { setPreview(null); setFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/75 rounded-full text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-md bg-red-50 dark:bg-red-900/30 p-4 border border-red-200 dark:border-red-800">
            <h3 className="text-sm font-medium text-red-800 dark:text-red-400">{error}</h3>
          </div>
        )}

        </form>

        {/* STICKY FOOTER */}
        <div className="fixed bottom-0 left-0 md:left-[260px] right-0 p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20 flex justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-8 py-3 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none disabled:opacity-50 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                AI is analyzing your complaint...
              </>
            ) : (
              <>
                <UploadCloud className="mr-2 h-5 w-5" />
                Submit Complaint
              </>
            )}
          </button>
        </div>
      </>
    )}
    </div>
  )
}



