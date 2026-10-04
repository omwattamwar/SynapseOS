import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, addDoc, updateDoc, doc, increment } from 'firebase/firestore';

export async function checkAndEscalateSLA(complaint: any) {
  if (!complaint.sla_deadline || !complaint.department || !complaint.assigned_to) return null;
  if (complaint.status === 'resolved' || complaint.status === 'verified') return null;

  const deadline = new Date(complaint.sla_deadline).getTime();
  const now = Date.now();
  
  if (now <= deadline) return null; // Not breached

  const daysOverdue = Math.floor((now - deadline) / (1000 * 60 * 60 * 24));
  
  // Create breach record if it doesn't exist
  const breachesRef = collection(db, 'sla_breaches');
  const q = query(breachesRef, where('complaintId', '==', complaint.id));
  const snap = await getDocs(q);
  
  if (snap.empty) {
    await addDoc(breachesRef, {
      complaintId: complaint.id,
      department: complaint.department,
      technicianId: complaint.assigned_to,
      breachedAt: new Date().toISOString(),
      daysOverdue: daysOverdue,
      severity: complaint.severity || 'MEDIUM',
      resolvedAt: null
    });
  } else {
    // Update days overdue
    const breachDoc = snap.docs[0];
    await updateDoc(doc(db, 'sla_breaches', breachDoc.id), {
      daysOverdue: daysOverdue
    });
  }

  // Calculate department breaches in last 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const deptQ = query(
    collection(db, 'sla_breaches'),
    where('department', '==', complaint.department),
    where('breachedAt', '>=', thirtyDaysAgo)
  );
  const deptSnap = await getDocs(deptQ);
  const breachCount = deptSnap.size;

  let escalationLevel = 'NONE';
  let penalty = 0;

  if (breachCount >= 4) {
    escalationLevel = 'RED';
    penalty = 25;
  } else if (breachCount >= 2) {
    escalationLevel = 'ORANGE';
    penalty = 10;
  } else if (breachCount === 1) {
    escalationLevel = 'YELLOW';
  }

  // Update department accountability score if we have a penalty (optional implementation depending on DB structure)
  // You would typically have a departments collection here
  
  // Track individual technician misses
  const techQ = query(
    collection(db, 'sla_breaches'),
    where('technicianId', '==', complaint.assigned_to),
    where('breachedAt', '>=', thirtyDaysAgo)
  );
  const techSnap = await getDocs(techQ);
  const techMisses = techSnap.size;
  
  let techStatus = 'OK';
  if (techMisses >= 5) techStatus = 'REVIEW';
  else if (techMisses >= 3) techStatus = 'WARN';

  return { escalationLevel, breachCount, techStatus, techMisses };
}

