"use client"

import { ArrowLeft, Info, Camera, CheckCircle, Clock } from "lucide-react"
import Link from "next/link"
import { useEffect, useState, useRef } from "react"
import { db } from "@/lib/firebase"
import { doc, getDoc } from "firebase/firestore"
import { updateJobStatus, uploadAfterPhoto } from "./actions"

export default function JobDetail({ params }: { params: { id: string } }) {
  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    async function fetchJob() {
      const docRef = doc(db, 'complaints', params.id)
      const docSnap = await getDoc(docRef)
      
      if (docSnap.exists()) {
        setJob({ id: docSnap.id, ...docSnap.data() })
      }
      setLoading(false)
    }
    fetchJob()
  }, [params.id])

  const handleStatusChange = async (status: 'in_progress' | 'resolved') => {
    setUpdating(true)
    try {
      await updateJobStatus(params.id, status)
      setJob({ ...job, status, resolved_at: status === 'resolved' ? new Date().toISOString() : job.resolved_at })
    } catch (error: any) {
      alert(error.message)
    }
    setUpdating(false)
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUpdating(true)
    const formData = new FormData()
    formData.append("file", file)
    try {
      const result = await uploadAfterPhoto(params.id, formData)
      setJob({ ...job, after_photo_url: result.url })
    } catch (error: any) {
      alert(error.message)
    }
    setUpdating(false)
  }

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading job details...</div>
  }

  if (!job) {
    return (
      <div className="space-y-6">
        <div>
          <Link href="/staff/dashboard" className="inline-flex items-center text-sm font-medium text-amber-600 hover:text-amber-500">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Dashboard
          </Link>
        </div>
        <div className="text-center rounded-lg border border-slate-200 dark:border-slate-700 p-12 bg-white dark:bg-slate-800">
          <Info className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-500" />
          <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">Job Not Found</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            The job you are looking for does not exist or you are not assigned to it.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <Link href="/staff/dashboard" className="inline-flex items-center text-sm font-medium text-amber-600 hover:text-amber-500">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 p-6 space-y-8">
        <div>
           <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{job.category} Issue</h2>
           <p className="text-slate-500 dark:text-slate-400">{job.description}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
           <div>
              <p className="font-semibold text-slate-900 dark:text-white">Status</p>
              <p className="text-slate-500 dark:text-slate-400">{job.status}</p>
           </div>
           <div>
              <p className="font-semibold text-slate-900 dark:text-white">Severity</p>
              <p className="text-slate-500 dark:text-slate-400">{job.ai_severity}</p>
           </div>
        </div>

        {job.before_photo_url && (
          <div>
            <p className="font-semibold text-slate-900 dark:text-white mb-2">Before Photo</p>
            <img src={job.before_photo_url} alt="Before" className="max-w-md rounded-lg border border-slate-200 dark:border-slate-700" />
          </div>
        )}

        {job.after_photo_url && (
          <div>
            <p className="font-semibold text-slate-900 dark:text-white mb-2">After Photo</p>
            <img src={job.after_photo_url} alt="After" className="max-w-md rounded-lg border border-slate-200 dark:border-slate-700" />
          </div>
        )}

        <div className="pt-6 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-4">
          {job.status === 'open' && (
            <button 
              onClick={() => handleStatusChange('in_progress')}
              disabled={updating}
              className="inline-flex justify-center items-center rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
            >
              <Clock className="mr-2 h-4 w-4" />
              Mark as In Progress
            </button>
          )}

          {job.status === 'in_progress' && (
            <>
              <input 
                type="file" 
                accept="image/*" 
                className="hidden" 
                ref={fileInputRef} 
                onChange={handlePhotoUpload}
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={updating}
                className="inline-flex justify-center items-center rounded-md bg-slate-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 disabled:opacity-50"
              >
                <Camera className="mr-2 h-4 w-4" />
                {job.after_photo_url ? "Re-upload After Photo" : "Upload After Photo"}
              </button>
              
              <button 
                onClick={() => handleStatusChange('resolved')}
                disabled={updating || !job.after_photo_url}
                className="inline-flex justify-center items-center rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                title={!job.after_photo_url ? "You must upload an after photo first" : ""}
              >
                <CheckCircle className="mr-2 h-4 w-4" />
                Mark as Resolved
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}


