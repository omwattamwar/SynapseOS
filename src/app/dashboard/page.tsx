import { getAdminDb } from "@/lib/firebase-admin"
import { getServerActor } from "@/lib/server-auth"
import { Clock, CheckCircle, FileText, AlertTriangle, Activity, Map as MapIcon, PlusCircle } from "lucide-react"
import Link from "next/link"
import { PageHeader } from "@/components/layout/PageHeader"

interface DashboardComplaint {
  id: string;
  status?: string;
  ai_severity?: string;
  created_at?: string;
  category?: string;
  description?: string;
  pointsAwarded?: number;
  building?: string;
  room?: string;
}

export default async function StudentDashboard() {
  const actor = await getServerActor();
  const adminDb = getAdminDb();

  let fullName = actor?.full_name || "Student";
  let allComplaints: DashboardComplaint[] = [];
  let campusData: Array<{ status?: string; ai_severity?: string }> = [];

  if (adminDb && actor?.uid) {
    const [profileSnap, userComplaintsSnap, allCampusSnap] = await Promise.all([
      adminDb.collection("profiles").doc(actor.uid).get(),
      adminDb.collection("complaints").where("user_id", "==", actor.uid).get(),
      adminDb.collection("complaints").get(),
    ]);

    if (profileSnap.exists) {
      const pData = profileSnap.data() as Record<string, unknown>;
      if (typeof pData.full_name === "string" && pData.full_name) {
        fullName = pData.full_name;
      }
    }

    allComplaints = userComplaintsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DashboardComplaint, "id">),
    }));
    allComplaints.sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );

    campusData = allCampusSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        status: typeof data.status === "string" ? data.status : undefined,
        ai_severity: typeof data.ai_severity === "string" ? data.ai_severity : undefined,
      };
    });
  }

  const firstName = fullName.split(" ")[0];
  const inProgressCount = allComplaints.filter((c) =>
    ["open", "submitted", "assigned", "in_progress", "need_more_time", "escalated"].includes(c.status || "")
  ).length;
  const resolvedCount = allComplaints.filter((c) =>
    ["resolved", "resolved_pending_verification", "verified"].includes(c.status || "")
  ).length;

  const hasAnyData = campusData.length > 0;
  let campusHealth = 100;
  if (campusData.length > 0) {
    const severityWeights: { [key: string]: number } = { CRITICAL: 10, HIGH: 7, MEDIUM: 4, LOW: 2 };
    const totalPenalty = campusData
      .filter((c) => !["resolved", "resolved_pending_verification", "verified", "withdrawn", "spam"].includes(c.status || ""))
      .reduce((sum, c) => sum + (severityWeights[c.ai_severity || ""] || 3), 0);
    campusHealth = Math.max(0, Math.round(100 - Math.min(totalPenalty * 2, 100)));
  }

  const recentActivity = allComplaints.slice(0, 5);

  return (
    <div className="mx-auto max-w-7xl pb-12">
      <PageHeader 
        title="Dashboard" 
        subtitle={`Welcome back, ${firstName}. Here's your complaint overview.`}
        action={
          <Link href="/dashboard/raise-complaint" className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium flex items-center gap-2 transition-colors">
            <PlusCircle className="h-4 w-4" /> Raise Complaint
          </Link>
        }
      />

      <div className="space-y-6">
        
        {/* Row 1: Stat Cards */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between hover:border-blue-400 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">My Complaints</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                <FileText className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline">
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{allComplaints.length}</p>
            </div>
          </div>
          
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between hover:border-amber-400 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">In Progress</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline">
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{inProgressCount}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between hover:border-emerald-400 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Resolved</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
                <CheckCircle className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline">
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-50">{resolvedCount}</p>
            </div>
          </div>
        </div>

        {/* Row 2: Recent Activity + Campus Health */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          
          {/* Left Column (60%) */}
          <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col">
            <div className="border-b border-slate-200 dark:border-slate-800 p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">Recent Activity</h3>
            </div>
            
            {recentActivity.length === 0 ? (
              <div className="p-12 text-center flex-1 flex flex-col items-center justify-center">
                <div className="mx-auto h-12 w-12 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center border border-slate-200 dark:border-slate-700 mb-4">
                  <FileText className="h-6 w-6 text-slate-400" />
                </div>
                <h3 className="text-sm font-medium text-slate-900 dark:text-slate-50 mb-1">No activity yet</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">Your reported issues will appear here.</p>
                <Link href="/dashboard/raise-complaint" className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-medium">
                  Raise your first complaint
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto">
                {recentActivity.map((complaint) => (
                  <Link key={complaint.id} href={`/dashboard/complaints/${complaint.id}`} className="block p-6 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="rounded-full bg-slate-100 dark:bg-slate-800 p-2 shrink-0 group-hover:bg-white dark:group-hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700">
                          <AlertTriangle className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">{complaint.category}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{complaint.description}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                          {(complaint.pointsAwarded ?? 0) > 0 && (
                            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400 border border-amber-300 dark:border-amber-700">
                              +{complaint.pointsAwarded} CC
                            </span>
                          )}
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium
                            ${complaint.status === 'open' ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border border-amber-200 dark:border-amber-800' : ''}
                            ${complaint.status === 'resolved' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' : ''}
                            ${complaint.status === 'in_progress' ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800' : ''}
                            ${['open', 'resolved', 'in_progress'].includes(complaint.status || '') ? '' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}
                          `}>
                            {complaint.status}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 dark:text-slate-500">{complaint.created_at ? new Date(complaint.created_at).toLocaleDateString() : ''}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right Column (40%) */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col">
            <div className="border-b border-slate-200 dark:border-slate-800 p-6 flex justify-between items-center">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">Campus Health</h3>
              <Activity className="h-4 w-4 text-slate-400" />
            </div>
            <div className="flex-1 p-6 flex flex-col items-center justify-center">
              {!hasAnyData ? (
                <div className="text-center">
                  <div className="mx-auto h-12 w-12 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center border border-slate-200 dark:border-slate-700 mb-4">
                    <MapIcon className="h-6 w-6 text-slate-400" />
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Campus data not available</p>
                </div>
              ) : (
                <>
                  <div className="relative w-40 h-40 flex items-center justify-center mb-6">
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                      <circle className="text-slate-100 dark:text-slate-800 stroke-current" strokeWidth="10" cx="50" cy="50" r="40" fill="transparent" />
                      <circle className="text-emerald-500 stroke-current" strokeWidth="10" strokeDasharray="251.2" strokeDashoffset={251.2 - (251.2 * campusHealth) / 100} strokeLinecap="round" cx="50" cy="50" r="40" fill="transparent" />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center">
                      <span className="text-4xl font-bold text-slate-900 dark:text-slate-50">{campusHealth}%</span>
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Health</span>
                    </div>
                  </div>
                  <Link href="/dashboard/campus-map" className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-center transition-colors">
                    View Full Map
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div>
          <h3 className="text-sm font-medium text-slate-900 dark:text-slate-50 mb-4">Quick Actions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <Link href="/dashboard/raise-complaint" className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex items-center gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors group">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform">
                <PlusCircle className="h-5 w-5" />
              </div>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">Raise a Complaint</span>
            </Link>
            
            <Link href="/dashboard/complaints" className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex items-center gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors group">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 group-hover:scale-110 transition-transform">
                <FileText className="h-5 w-5" />
              </div>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">View My Complaints</span>
            </Link>
            
            <Link href="/dashboard/campus-map" className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex items-center gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors group">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 group-hover:scale-110 transition-transform">
                <MapIcon className="h-5 w-5" />
              </div>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">View Campus Map</span>
            </Link>
          </div>
        </div>

      </div>
    </div>
  )
}


