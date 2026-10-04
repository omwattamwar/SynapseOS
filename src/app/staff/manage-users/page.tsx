"use client";

import { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { ShieldCheck, ShieldAlert, Users, PowerOff, UserCheck, Settings, Plus, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function ManageUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("ALL");
  const [errorMsg, setErrorMsg] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  async function loadUsers() {
    setLoading(true);
    setErrorMsg("");
    try {
      const snap = await getDocs(collection(db, "profiles"));
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUsers(data);
    } catch (e: any) {
      setErrorMsg("Failed to load users: " + e.message);
    }
    setLoading(false);
  }

  const handleAction = async (uid: string, action: string) => {
    setActionLoading(uid);
    try {
      const ref = doc(db, "profiles", uid);
      if (action === "PROMOTE_ADMIN") {
        await updateDoc(ref, { accountType: "staff", staffRole: "admin", role: "admin" });
      } else if (action === "PROMOTE_SUPER") {
        await updateDoc(ref, { accountType: "staff", staffRole: "super_admin", role: "super_admin" });
      } else if (action === "DEMOTE_USER") {
        await updateDoc(ref, { accountType: "user", userType: "faculty", staffRole: null, role: "faculty" });
      } else if (action === "DEACTIVATE") {
        await updateDoc(ref, { disabled: true });
      } else if (action === "ACTIVATE") {
        await updateDoc(ref, { disabled: false });
      }
      await loadUsers();
    } catch (e: any) {
      alert("Action failed: " + e.message);
    }
    setActionLoading(null);
  };

  const filtered = users.filter(u => {
    if (filter === "USERS") return u.accountType === "user" || ["student", "faculty"].includes(u.role?.toLowerCase());
    if (filter === "STAFF") return u.accountType === "staff" || ["admin", "super_admin", "maintenance"].includes(u.role?.toLowerCase());
    if (filter === "ADMINS") return u.staffRole === "admin" || u.staffRole === "super_admin" || ["admin", "super_admin"].includes(u.role?.toLowerCase());
    if (filter === "MAINTENANCE") return u.staffRole === "maintenance" || u.role?.toLowerCase() === "maintenance";
    return true;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
            Manage Users
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Super Admin control panel for roles and access.
          </p>
        </div>
        <Link href="/signup?tab=staff" className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-500">
          <Plus className="-ml-1 mr-2 h-4 w-4" />
          Create Staff Account
        </Link>
      </div>

      <div className="flex space-x-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-lg w-fit">
        {["ALL", "USERS", "STAFF", "ADMINS", "MAINTENANCE"].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors
              ${filter === f 
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white' 
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
        {errorMsg ? (
          <div className="p-12 text-center text-red-500 font-semibold">{errorMsg}</div>
        ) : loading ? (
          <div className="p-12 text-center text-slate-500 flex flex-col items-center">
            <Loader2 className="h-8 w-8 animate-spin mb-4 text-slate-400" />
            Loading users...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-900/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Type / Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Department</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider">Trust Score</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-200 dark:divide-slate-700">
                {filtered.map(user => (
                  <tr key={user.id} className={`${user.disabled ? 'opacity-50 bg-slate-50 dark:bg-slate-900/50' : ''}`}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white">
                      {user.full_name} {user.disabled && <span className="ml-2 text-xs text-red-500">(Disabled)</span>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">{user.email}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full 
                        ${user.staffRole === 'super_admin' || user.role === 'super_admin' ? 'bg-purple-100 text-purple-800' :
                          user.staffRole === 'admin' || user.role === 'admin' ? 'bg-blue-100 text-blue-800' :
                          user.staffRole === 'maintenance' || user.role === 'maintenance' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-800'}`}>
                        {user.staffRole || user.userType || user.role || 'user'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">{user.department || 'N/A'}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-bold">
                      <span className={`${
                        (user.trustScore || 70) >= 90 ? 'text-emerald-600 dark:text-emerald-400' :
                        (user.trustScore || 70) >= 70 ? 'text-blue-600 dark:text-blue-400' :
                        (user.trustScore || 70) >= 50 ? 'text-yellow-600 dark:text-yellow-400' :
                        'text-red-600 dark:text-red-400'
                      }`}>
                        {user.trustScore || 70}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                      {actionLoading === user.id ? (
                        <span className="text-slate-400 text-xs inline-flex items-center"><Loader2 className="h-3 w-3 animate-spin mr-1"/> Processing...</span>
                      ) : (
                        <>
                          {(!user.staffRole && user.role !== 'admin' && user.role !== 'super_admin') && (
                            <button onClick={() => handleAction(user.id, "PROMOTE_ADMIN")} className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300">Promote to Admin</button>
                          )}
                          {(user.staffRole === 'admin' || user.role === 'admin') && (
                            <button onClick={() => handleAction(user.id, "PROMOTE_SUPER")} className="text-purple-600 hover:text-purple-900 dark:text-purple-400 dark:hover:text-purple-300">Make Super Admin</button>
                          )}
                          {(user.staffRole === 'admin' || user.role === 'admin') && (
                            <button onClick={() => handleAction(user.id, "DEMOTE_USER")} className="text-amber-600 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300">Demote</button>
                          )}
                          {!user.disabled ? (
                            <button onClick={() => handleAction(user.id, "DEACTIVATE")} className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 ml-2">Deactivate</button>
                          ) : (
                            <button onClick={() => handleAction(user.id, "ACTIVATE")} className="text-emerald-600 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300 ml-2">Activate</button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

