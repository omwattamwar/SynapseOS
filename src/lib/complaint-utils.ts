/**
 * SynapseOS Complaint Utilities & Canonical Schema Helpers
 * Ensures consistent handling of image URLs, lifecycle statuses,
 * assignment fields, and notifications across Student, Faculty, Admin, and Maintenance.
 */

import { db } from "@/lib/firebase";
import { collection, addDoc } from "firebase/firestore";

export type ComplaintStatus = 
  | 'submitted'
  | 'open' 
  | 'assigned' 
  | 'in_progress' 
  | 'need_more_time' 
  | 'escalated' 
  | 'resolved_pending_verification'
  | 'resolved' 
  | 'verified' 
  | 'spam' 
  | 'withdrawn';

/**
 * Resolves the Before Photo URL deterministically across canonical and legacy aliases.
 */
export function getComplaintBeforeImageUrl(complaint: any): string | null {
  if (!complaint) return null;
  const url = 
    complaint.before_photo_url || 
    complaint.image_url || 
    complaint.beforePhotoUrl || 
    complaint.imageUrl;
  
  if (typeof url === 'string' && url.trim().length > 0) {
    return url.trim();
  }
  return null;
}

/**
 * Resolves the After / Repair Photo URL deterministically across canonical and legacy aliases.
 * Order of precedence:
 * 1. afterPhotoUrl (canonical)
 * 2. after_photo_url
 * 3. afterImageUrl
 * 4. after_image_url
 * Returns null if none exists, empty, or invalid.
 */
export function getComplaintAfterImageUrl(complaint: any): string | null {
  if (!complaint) return null;
  const candidates = [
    complaint.afterPhotoUrl,
    complaint.after_photo_url,
    complaint.afterImageUrl,
    complaint.after_image_url
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed.length > 0 && trimmed !== 'null' && trimmed !== 'undefined') {
        return trimmed;
      }
    }
  }

  return null;
}

/**
 * Extracts assigned technician details safely.
 * Returns isAssigned: false when no technician has been explicitly assigned by Admin.
 * NEVER defaults to generic "Technician".
 */
export function getAssignedTechnician(complaint: any): {
  uid: string | null;
  name: string;
  email: string;
  department: string;
  assignedAt: string | null;
  isAssigned: boolean;
} {
  if (!complaint) {
    return { uid: null, name: 'Waiting for Admin Assignment', email: '', department: '', assignedAt: null, isAssigned: false };
  }

  const rawUid = complaint.assigned_to || complaint.assignedToUid || null;
  const uid = (typeof rawUid === 'string' && rawUid.trim().length > 0 && rawUid.trim() !== 'null') ? rawUid.trim() : null;

  if (!uid) {
    return { 
      uid: null, 
      name: 'Waiting for Admin Assignment', 
      email: '', 
      department: '', 
      assignedAt: null, 
      isAssigned: false 
    };
  }

  const rawName = complaint.assigned_to_name || complaint.assignedToName || complaint.assignedTechnicianName || null;
  const name = (typeof rawName === 'string' && rawName.trim().length > 0) ? rawName.trim() : 'Assigned Technician';
  const email = complaint.assigned_to_email || complaint.assignedToEmail || complaint.assignedTechnicianEmail || '';
  const department = complaint.assigned_to_dept || complaint.assignedToDepartment || complaint.assignedTechnicianDepartment || 'Maintenance Department';
  const assignedAt = complaint.assigned_at || complaint.assignedAt || null;

  return { uid, name, email, department, assignedAt, isAssigned: true };
}

/**
 * Provides UI-friendly badge styling, user messages, and display labels
 * across Student, Admin, and Maintenance roles.
 */
export function getStatusDisplay(
  statusRaw: string | null | undefined, 
  role: 'student' | 'admin' | 'maintenance' = 'student'
): {
  key: string;
  label: string;
  badgeClass: string;
  borderClass: string;
  description: string;
} {
  const status = (statusRaw || 'submitted').toLowerCase().trim();

  switch (status) {
    case 'submitted':
    case 'open':
      return {
        key: 'submitted',
        label: role === 'admin' ? 'Awaiting Review' : 'Submitted',
        badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
        borderClass: 'border-blue-200 dark:border-blue-900/50',
        description: 'Your complaint has been submitted and is waiting for administrative review.'
      };

    case 'assigned':
      return {
        key: 'assigned',
        label: role === 'maintenance' ? 'New Assigned Job' : (role === 'admin' ? 'Technician Assigned' : 'Assigned'),
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        borderClass: 'border-amber-200 dark:border-amber-900/50',
        description: 'Maintenance technician assigned.'
      };

    case 'in_progress':
    case 'in progress':
      return {
        key: 'in_progress',
        label: 'Under Maintenance',
        badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
        borderClass: 'border-cyan-200 dark:border-cyan-900/50',
        description: 'Complaint is actively under maintenance repair.'
      };

    case 'need_more_time':
      return {
        key: 'need_more_time',
        label: role === 'student' ? 'Need More Time' : 'Additional Time Requested',
        badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
        borderClass: 'border-orange-200 dark:border-orange-900/50',
        description: 'The maintenance team needs additional time to complete the repair.'
      };

    case 'escalated':
      return {
        key: 'escalated',
        label: 'Escalated',
        badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
        borderClass: 'border-red-200 dark:border-red-900/50',
        description: 'Complaint escalated for high-priority administrative intervention.'
      };

    case 'resolved_pending_verification':
    case 'resolved':
      return {
        key: 'resolved_pending_verification',
        label: role === 'maintenance' 
          ? 'Waiting for Admin Verification' 
          : (role === 'admin' ? 'Awaiting Verification' : 'Resolved — Awaiting Verification'),
        badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
        borderClass: 'border-purple-200 dark:border-purple-900/50',
        description: 'Repair completed. Awaiting administrative verification.'
      };

    case 'verified':
      return {
        key: 'verified',
        label: role === 'maintenance' ? 'Completed & Verified' : 'Resolved & Verified',
        badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
        borderClass: 'border-emerald-200 dark:border-emerald-900/50',
        description: 'Repair verified and closed by campus administration.'
      };

    case 'spam':
      return {
        key: 'spam',
        label: 'Spam / Invalid',
        badgeClass: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
        borderClass: 'border-slate-300 dark:border-slate-700',
        description: 'Flagged as invalid or non-actionable by campus administration.'
      };

    case 'withdrawn':
      return {
        key: 'withdrawn',
        label: 'Withdrawn',
        badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
        borderClass: 'border-slate-200 dark:border-slate-800',
        description: 'Withdrawn by the reporter.'
      };

    default:
      return {
        key: status,
        label: status.toUpperCase(),
        badgeClass: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
        borderClass: 'border-slate-200 dark:border-slate-800',
        description: ''
      };
  }
}

/**
 * Creates in-app notifications in Firestore notifications collection.
 */
export async function sendNotification(params: {
  userId?: string;
  targetRole?: 'admin' | 'maintenance' | 'student';
  title: string;
  message: string;
  type: string;
  complaintId?: string;
}) {
  try {
    await addDoc(collection(db, "notifications"), {
      userId: params.userId || null,
      targetRole: params.targetRole || null,
      title: params.title,
      message: params.message,
      type: params.type,
      complaintId: params.complaintId || null,
      read: false,
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn("Failed to create in-app notification:", err);
  }
}
