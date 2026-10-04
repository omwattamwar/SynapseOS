"use server"

import { db, app } from "@/lib/firebase"
import { doc, updateDoc } from "firebase/firestore"
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage"
import { revalidatePath } from "next/cache"

export async function updateJobStatus(complaintId: string, status: 'in_progress' | 'resolved') {
  const updates: any = { status }
  if (status === 'resolved') {
    updates.resolved_at = new Date().toISOString()
  }

  const docRef = doc(db, 'complaints', complaintId)
  await updateDoc(docRef, updates)

  revalidatePath(`/maintenance/job-detail/${complaintId}`)
  return { success: true }
}

export async function uploadAfterPhoto(complaintId: string, formData: FormData) {
  const file = formData.get("file") as File
  if (!file) throw new Error("File is required")

  const fileExt = file.name.split('.').pop()
  const fileName = `complaints/after-${complaintId}-${Date.now()}.${fileExt}`

  const storage = getStorage(app)
  const storageRef = ref(storage, fileName)
  
  const arrayBuffer = await file.arrayBuffer()
  const buffer = new Uint8Array(arrayBuffer)
  
  await uploadBytes(storageRef, buffer, { contentType: file.type })
  const publicUrl = await getDownloadURL(storageRef)

  const docRef = doc(db, 'complaints', complaintId)
  await updateDoc(docRef, { after_photo_url: publicUrl })

  revalidatePath(`/maintenance/job-detail/${complaintId}`)
  return { success: true, url: publicUrl }
}

