"use server"

import { db, storage } from "@/lib/firebase"
import { doc, updateDoc } from "firebase/firestore"
import { ref, uploadBytes, getDownloadURL } from "firebase/storage"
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

  const fileExt = file.name ? file.name.split('.').pop() || 'jpg' : 'jpg'
  const fileName = `complaints/${complaintId}/after_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`

  const storageRef = ref(storage, fileName)
  
  const arrayBuffer = await file.arrayBuffer()
  const buffer = new Uint8Array(arrayBuffer)
  
  await uploadBytes(storageRef, buffer, { contentType: file.type || "image/jpeg" })
  const publicUrl = await getDownloadURL(storageRef)

  const docRef = doc(db, 'complaints', complaintId)
  await updateDoc(docRef, { 
    afterPhotoUrl: publicUrl,
    after_photo_url: publicUrl,
    afterImageUrl: publicUrl,
    after_image_url: publicUrl
  })

  revalidatePath(`/maintenance/job-detail/${complaintId}`)
  return { success: true, url: publicUrl }
}

