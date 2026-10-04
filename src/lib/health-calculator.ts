/**
 * SynapseOS Canonical Health & Room-Complaint Calculation
 * Provides shared formulas and matching logic across Campus Health,
 * Digital Twin, and Campus Map.
 */

export function normalizeStr(str: string | null | undefined): string {
  if (!str) return '';
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Canonical Active and Resolved complaint statuses
export const CANONICAL_ACTIVE_STATUSES = [
  'submitted', 
  'open', 
  'pending', 
  'assigned', 
  'in_progress', 
  'in progress',
  'need_more_time', 
  'escalated'
] as const;

export const CANONICAL_RESOLVED_STATUSES = [
  'resolved_pending_verification', 
  'resolved', 
  'verified', 
  'closed', 
  'completed'
] as const;

export function isActiveComplaint(status: string | null | undefined): boolean {
  if (!status) return false;
  return CANONICAL_ACTIVE_STATUSES.includes(status.trim().toLowerCase() as any);
}

export function isResolvedComplaint(status: string | null | undefined): boolean {
  if (!status) return false;
  return CANONICAL_RESOLVED_STATUSES.includes(status.trim().toLowerCase() as any);
}

// Map common room name variations between form campusData and Firestore rooms
export const ROOM_ALIAS_MAP: Record<string, string[]> = {
  // b4: Amenities & Student Center
  'maincafeteria': ['maincanteen', 'cafe'],
  'coffeestore': ['cafe'],
  'mainauditorium': ['auditorium'],
  'healthcenter': ['gymnasium'],
  // b3: Library & Administration Block
  'centrallibrary': ['digitallibrary', 'booksectiona', 'readinghall1'],
  'readinghall1': ['readinghall1'],
  'digitallibrary': ['digitallibrary'],
  // b2: Instrumentation Engineering Building
  'laba': ['lab1101', 'workshop1'],
  'labb': ['lab1102', 'workshop2'],
  'labc': ['lab1201'],
  'projectlab': ['lab1202'],
  'staffroom1': ['facultyroom2', 'facultyroom1'],
  'staffroom2': ['facultyroom2'],
  'hodcabin': ['facultyroom2'],
  // b1: Main Academic Building
  'lab1104': ['lab103'],
  'lab1019a': ['lab203'],
  'lab1016': ['lab304'],
  'lab302': ['lab304'],
  'seminarhall1': ['seminarhall'],
  'seminarhall2': ['seminarhall']
};

/**
 * Matches a Firestore complaint to a room record.
 */
export function matchComplaintToRoom(complaint: any, room: any): boolean {
  if (!complaint || !room) return false;

  // If complaint has a building_id and room has a building_id, enforce building alignment
  if (complaint.building_id && room.building_id && complaint.building_id !== room.building_id) {
    return false;
  }

  // Direct ID matches
  if (complaint.room_id && (complaint.room_id === room.id || complaint.room_id === room.name)) return true;
  if (complaint.room && (complaint.room === room.id || complaint.room === room.name)) return true;

  const rNorm = normalizeStr(room.name);
  if (!rNorm) return false;

  const cRoomIdNorm = normalizeStr(complaint.room_id);
  const cRoomNorm = normalizeStr(complaint.room);
  const cLocNorm = normalizeStr(complaint.location);

  // Direct normalized substring match
  if (cRoomIdNorm && cRoomIdNorm.includes(rNorm)) return true;
  if (cRoomNorm && cRoomNorm.includes(rNorm)) return true;
  if (cLocNorm && cLocNorm.includes(rNorm)) return true;

  // Check alias dictionary
  for (const [aliasKey, targetNorms] of Object.entries(ROOM_ALIAS_MAP)) {
    if (cRoomIdNorm.includes(aliasKey) || cRoomNorm.includes(aliasKey) || cLocNorm.includes(aliasKey)) {
      if (targetNorms.includes(rNorm)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Matches a Firestore complaint to a building record.
 */
export function matchComplaintToBuilding(complaint: any, building: any): boolean {
  if (!complaint || !building) return false;

  if (complaint.building_id && complaint.building_id === building.id) return true;
  if (complaint.building && (complaint.building === building.id || complaint.building === building.name)) return true;

  const bNameLower = (building.name || '').toLowerCase();
  if (bNameLower) {
    if (complaint.location && complaint.location.toLowerCase().includes(bNameLower)) return true;
    if (complaint.room_id && complaint.room_id.toLowerCase().includes(bNameLower)) return true;
    if (complaint.room && complaint.room.toLowerCase().includes(bNameLower)) return true;
  }

  return false;
}

/**
 * Canonical Room Health Score formula:
 * Health Score = 100 - (8 * active) - (2 * resolved)
 * Clamped to [0, 100].
 */
export function calculateRoomHealth(complaints: any[]): number {
  if (!complaints || complaints.length === 0) return 100;
  
  const active = complaints.filter(c => isActiveComplaint(c.status)).length;
  const resolved = complaints.filter(c => isResolvedComplaint(c.status)).length;
  
  const score = 100 - (active * 8) - (resolved * 2);
  
  return Math.max(0, Math.min(100, score));
}

/**
 * Canonical Health Score formula across buildings and rooms:
 * Health Score = clamp(100 - (8 * active) - (2 * resolved), 0, 100)
 */
export function calculateHealthScore(complaints: any[]): number {
  return calculateRoomHealth(complaints);
}

/**
 * Canonical Building Health Score:
 * Building score = average of all rooms in the building
 */
export function calculateBuildingHealth(rooms: any[]): number {
  if (!rooms || rooms.length === 0) return 100;
  const validScores = rooms
    .map(r => (typeof r.calculated_health === 'number' ? r.calculated_health : r.health_score))
    .filter(s => typeof s === 'number' && !isNaN(s));

  if (validScores.length === 0) return 100;
  return Math.round(validScores.reduce((acc, s) => acc + s, 0) / validScores.length);
}

export type HealthStatus = 'healthy' | 'attention' | 'critical';

/**
 * Derives canonical health status from calculated health score:
 * - 80–100: 'healthy' (GREEN)
 * - 50–79:  'attention' (YELLOW)
 * - 0–49:   'critical' (RED)
 */
export function getHealthStatus(score: number): HealthStatus {
  if (score >= 80) return 'healthy';
  if (score >= 50) return 'attention';
  return 'critical';
}

export function getHealthDisplayLabel(status: string): string {
  switch (status) {
    case 'healthy':
      return 'Healthy';
    case 'attention':
    case 'monitor':
    case 'warning':
      return 'Attention';
    case 'critical':
      return 'Critical';
    default:
      return 'Healthy';
  }
}

export function getHealthColorClasses(status: string) {
  const map: Record<string, any> = {
    healthy: {
      bg: 'bg-emerald-50/70 dark:bg-emerald-950/20',
      border: 'border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-300 dark:hover:border-emerald-700',
      text: 'text-emerald-700 dark:text-emerald-300',
      dot: 'bg-emerald-500',
      badgeBg: 'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      scoreText: 'text-emerald-700 dark:text-emerald-400',
      activeText: 'text-emerald-950 dark:text-emerald-200'
    },
    attention: {
      bg: 'bg-amber-50/70 dark:bg-amber-950/20',
      border: 'border-amber-200 dark:border-amber-800/80 hover:border-amber-300 dark:hover:border-amber-700',
      text: 'text-amber-800 dark:text-amber-300',
      dot: 'bg-amber-500',
      badgeBg: 'bg-amber-100/90 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      scoreText: 'text-amber-700 dark:text-amber-400',
      activeText: 'text-amber-950 dark:text-amber-200'
    },
    monitor: {
      bg: 'bg-amber-50/70 dark:bg-amber-950/20',
      border: 'border-amber-200 dark:border-amber-800/80 hover:border-amber-300 dark:hover:border-amber-700',
      text: 'text-amber-800 dark:text-amber-300',
      dot: 'bg-amber-500',
      badgeBg: 'bg-amber-100/90 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      scoreText: 'text-amber-700 dark:text-amber-400',
      activeText: 'text-amber-950 dark:text-amber-200'
    },
    warning: {
      bg: 'bg-amber-50/70 dark:bg-amber-950/20',
      border: 'border-amber-200 dark:border-amber-800/80 hover:border-amber-300 dark:hover:border-amber-700',
      text: 'text-amber-800 dark:text-amber-300',
      dot: 'bg-amber-500',
      badgeBg: 'bg-amber-100/90 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      scoreText: 'text-amber-700 dark:text-amber-400',
      activeText: 'text-amber-950 dark:text-amber-200'
    },
    critical: {
      bg: 'bg-rose-50/70 dark:bg-rose-950/20',
      border: 'border-rose-200 dark:border-rose-800/80 hover:border-rose-300 dark:hover:border-rose-700',
      text: 'text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-500',
      badgeBg: 'bg-rose-100/90 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      scoreText: 'text-rose-700 dark:text-rose-400',
      activeText: 'text-rose-950 dark:text-rose-200'
    },
  };
  return map[status] || map.healthy;
}
