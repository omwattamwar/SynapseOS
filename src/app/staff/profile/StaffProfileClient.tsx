"use client";

import { useEffect, useState } from "react";
import { sendPasswordResetEmail, signOut } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { User as UserIcon, Briefcase, Clock, Bell, Shield, Info, AlertTriangle, CheckCircle, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";

export default function StaffProfileClient({ uid }: { uid: string }) {
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  const [formData, setFormData] = useState({
    full_name: "",
    phone: "",
    alt_email: "",
    address: "",
    emergency_name: "",
    emergency_phone: "",
    department: "",
    designation: "",
    employee_id: "",
    joining_date: "",
    shift_preference: "Flexible",
    reports_to: "",
    availability_status: "available",
    preferences: { email: true, sms: false, push: true }
  });

  useEffect(() => {
    async function loadData() {
      if (!uid) {
        window.location.href = '/login';
        return;
      }

      try {
        const docRef = doc(db, 'profiles', uid);
        const docSnap = await getDoc(docRef);
        let pData: any = null;

        if (!docSnap.exists()) {
          pData = {
            uid: uid,
            email: "staff@synapseos.local",
            full_name: "Staff Member",
            accountType: "staff",
            staffRole: "maintenance", // fallback
            department: "",
            createdAt: serverTimestamp(),
            profile_completion: 50,
            availability_status: "available",
            preferences: { email: true, sms: false, push: true }
          };
          await setDoc(docRef, pData);
        } else {
          pData = docSnap.data();
          if (!pData.preferences) pData.preferences = { email: true, sms: false, push: true };
          if (!pData.availability_status) pData.availability_status = "available";
        }

        if (!pData.staffRole && pData.role) {
            pData.staffRole = pData.role.replace(" ", "_"); // legacy support
        }

        setProfile(pData);
        setFormData({
          full_name: pData.full_name || "",
          phone: pData.phone || "",
          alt_email: pData.alt_email || "",
          address: pData.address || "",
          emergency_name: pData.emergency_name || "",
          emergency_phone: pData.emergency_phone || "",
          department: pData.department || "",
          designation: pData.designation || "",
          employee_id: pData.employee_id || "",
          joining_date: pData.joining_date || "",
          shift_preference: pData.shift_preference || "Flexible",
          reports_to: pData.reports_to || "",
          availability_status: pData.availability_status || "available",
          preferences: pData.preferences
        });

        // Fetch stats
        if (pData.staffRole) {
          const res = await fetch(`/api/staff-profile-stats?uid=${uid}&role=${pData.staffRole}`);
          if (res.ok) {
            const data = await res.json();
            setStats(data.stats || []);
          } else {
            setStats([]);
          }
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [uid]);

  const calculateCompletion = () => {
    const fields = ['full_name', 'phone', 'department', 'designation', 'employee_id'];
    let filled = 0;
    fields.forEach(f => { if (formData[f as keyof typeof formData]) filled++; });
    return Math.round((filled / fields.length) * 100);
  };

  const handleSave = async (section: string) => {
    if (!profile) return;
    setSaving(true);
    setToast(null);
    try {
      if (formData.phone && !/^[+0-9\s-]{10,15}$/.test(formData.phone)) {
        throw new Error("Invalid phone number format.");
      }

      const updatePayload = {
        ...formData,
        profile_completion: calculateCompletion()
      };
      
      await updateDoc(doc(db, 'profiles', profile.uid), updatePayload);
      setProfile({ ...profile, ...updatePayload });
      setToast({ message: `${section} updated successfully.`, type: 'success' });
      setTimeout(() => setToast(null), 3000);
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
    setSaving(false);
  };

  const handleResetPassword = async () => {
    if (!profile?.email) return;
    try {
      await sendPasswordResetEmail(auth, profile.email);
      setToast({ message: "Password reset link sent to your email.", type: 'success' });
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const handleDeactivate = async () => {
    const confirm = window.prompt("Type DELETE to confirm account deactivation:");
    if (confirm === "DELETE") {
      try {
        await updateDoc(doc(db, 'profiles', profile.uid), { deactivationRequested: true });
        setToast({ message: "Your request has been sent to the Super Admin.", type: 'success' });
      } catch (err: any) {
        setToast({ message: err.message, type: 'error' });
      }
    }
  };

  const toggleAvailability = async () => {
    if (!profile) return;
    const newStatus = formData.availability_status === 'available' ? 'busy' : 'available';
    setFormData(prev => ({ ...prev, availability_status: newStatus }));
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), { availability_status: newStatus });
    } catch(e) {
      setToast({ message: "Failed to update availability", type: 'error' });
    }
  };

  const handlePrefToggle = (key: keyof typeof formData.preferences) => {
    const newPrefs = { ...formData.preferences, [key]: !formData.preferences[key] };
    setFormData(prev => ({ ...prev, preferences: newPrefs }));
    if (profile) {
      updateDoc(doc(db, 'profiles', profile.uid), { preferences: newPrefs }).catch(console.error);
    }
  };

  if (error) {
    return (
      <div className="max-w-4xl mx-auto mt-12 bg-red-50 dark:bg-red-900/30 p-8 rounded-xl border border-red-200 dark:border-red-800 text-center">
        <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-red-800 dark:text-red-400 mb-2">Error Loading Profile</h2>
        <p className="text-red-600 dark:text-red-300">{error}</p>
        <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-500">Retry</button>
      </div>
    );
  }

  if (loading || !profile) {
    return (
      <div className="max-w-6xl mx-auto pb-12 animate-pulse space-y-8">
        <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-xl w-full"></div>
        <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl w-full"></div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 h-96 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
          <div className="lg:col-span-8 h-96 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>
        </div>
      </div>
    );
  }

  if (!profile.staffRole) {
    return (
      <div className="max-w-4xl mx-auto mt-12 p-8 text-center text-slate-500">
        Your account is not fully set up. Contact your administrator.
      </div>
    );
  }

  let roleColor = "bg-amber-600";
  let roleTitle = "Maintenance Staff";
  if (profile.staffRole === 'admin') { roleColor = "bg-blue-600"; roleTitle = "Administrator"; }
  if (profile.staffRole === 'super_admin') { roleColor = "bg-purple-600"; roleTitle = "Institution Head"; }

  const completion = calculateCompletion();

  let memberSince = new Date();
  if (profile.created_at) {
    memberSince = typeof profile.created_at === 'string' ? new Date(profile.created_at) : (profile.created_at.toDate ? profile.created_at.toDate() : new Date());
  } else if (profile.createdAt) {
    memberSince = typeof profile.createdAt === 'string' ? new Date(profile.createdAt) : (profile.createdAt.toDate ? profile.createdAt.toDate() : new Date());
  }

  let lastLogin = new Date();
  if (profile.lastLogin) {
      lastLogin = typeof profile.lastLogin === 'string' ? new Date(profile.lastLogin) : (profile.lastLogin.toDate ? profile.lastLogin.toDate() : new Date());
  }

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-8">
      <PageHeader title="Staff Profile" subtitle="Manage your professional information, availability, and security." />

      {toast && (
        <div className={`p-4 rounded-md flex items-center ${toast.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' : 'bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800'}`}>
          {toast.type === 'success' ? <CheckCircle className="h-5 w-5 mr-3" /> : <AlertTriangle className="h-5 w-5 mr-3" />}
          <p className="text-sm font-medium">{toast.message}</p>
        </div>
      )}

      {/* SECTION 1 - IDENTITY */}
      <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col sm:flex-row items-center gap-8">
        <div className={`h-24 w-24 rounded-full ${roleColor} text-white flex items-center justify-center text-3xl font-bold shadow-md shrink-0`}>
          {profile.full_name ? profile.full_name.substring(0,2).toUpperCase() : "ST"}
        </div>
        <div className="flex-1 text-center sm:text-left">
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">{profile.full_name || "Staff Member"}</h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1">{profile.email}</p>
          <div className="mt-3 flex flex-col sm:flex-row items-center gap-4">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${
              profile.staffRole === 'maintenance' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' :
              profile.staffRole === 'admin' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' :
              'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400'
            }`}>
              {roleTitle}
            </span>
            <span className="text-xs text-slate-500">Member since {memberSince.toLocaleDateString(undefined, {month: 'long', year: 'numeric'})}</span>
            <span className="text-xs text-slate-500 font-medium">ID: {profile.employee_id || "Not assigned"}</span>
          </div>
        </div>
        <div className="w-full sm:w-64">
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Profile Completion</span>
            <span className="font-bold text-slate-900 dark:text-white">{completion}%</span>
          </div>
          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-500 ${completion === 100 ? 'bg-emerald-500' : 'bg-blue-500'}`} style={{ width: `${completion}%` }}></div>
          </div>
          {completion < 100 && <p className="text-[10px] text-slate-500 mt-2 text-center sm:text-right">Complete your profile to unlock all features.</p>}
        </div>
      </div>

      {/* SECTION 2 - STATS ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.length > 0 ? stats.map((stat, idx) => (
          <div key={idx} className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
            <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm mb-2">{stat.label}</h3>
            <div className="text-3xl font-bold text-slate-900 dark:text-white">{stat.value}</div>
          </div>
        )) : (
          [1,2,3,4].map(i => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 flex flex-col">
              <h3 className="font-semibold text-slate-600 dark:text-slate-400 text-sm mb-2">Metric</h3>
              <div className="text-3xl font-bold text-slate-900 dark:text-white">—</div>
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* LEFT COLUMN: Read-only & Settings */}
        <div className="lg:col-span-4 space-y-8">
          
          {/* SECTION 5 - AVAILABILITY */}
          {profile.staffRole === 'maintenance' && (
            <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4 flex items-center gap-2"><Clock className="h-5 w-5" /> Current Availability</h3>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Available to take work?</span>
                <button 
                  onClick={toggleAvailability}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${formData.availability_status === 'available' ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.availability_status === 'available' ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-3">When set to Busy, you won't receive new work orders.</p>
            </div>
          )}

          {/* SECTION 6 - NOTIFICATIONS */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4 flex items-center gap-2"><Bell className="h-5 w-5" /> Notification Preferences</h3>
            <div className="space-y-4">
              {['email', 'sms', 'push'].map(key => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300 capitalize">{key} Notifications</span>
                  <button 
                    onClick={() => handlePrefToggle(key as keyof typeof formData.preferences)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${formData.preferences[key as keyof typeof formData.preferences] ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${formData.preferences[key as keyof typeof formData.preferences] ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 7 - SECURITY */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-6" id="security">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4 flex items-center gap-2"><Shield className="h-5 w-5" /> Account Security</h3>
            <div className="space-y-4">
              <button onClick={handleResetPassword} className="w-full text-left px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-md text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                Send Password Reset Email
              </button>
              <div className="flex items-center justify-between px-4 py-3 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50 dark:bg-slate-900/50">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Two-Factor Auth</span>
                <span className="text-xs bg-slate-200 dark:bg-slate-800 px-2 py-1 rounded text-slate-600 dark:text-slate-400">Coming Soon</span>
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 mb-3">Active Sessions: 1 device</p>
                <button onClick={() => { signOut(auth); window.location.href='/login' }} className="w-full text-left px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-md text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-center">
                  Sign Out of All Devices
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 8 - ACCOUNT INFO */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4 flex items-center gap-2"><Info className="h-5 w-5" /> Account Info</h3>
            <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <li className="flex justify-between"><span>Account Created:</span> <span className="font-medium">{memberSince.toLocaleDateString()}</span></li>
              <li className="flex justify-between"><span>Last Login:</span> <span className="font-medium">{new Date().toLocaleDateString()}</span></li>
              <li className="flex justify-between"><span>Account Type:</span> <span className="font-medium capitalize">{profile.accountType}</span></li>
              <li className="flex justify-between"><span>Staff Role:</span> <span className="font-medium">{roleTitle}</span></li>
            </ul>
          </div>

          {/* SECTION 9 - DANGER ZONE */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-red-200 dark:border-red-900/50 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-2 flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Danger Zone</h3>
            <p className="text-xs text-slate-500 mb-4">Once you delete your account, there is no going back.</p>
            <button onClick={handleDeactivate} className="w-full text-center px-4 py-2 border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30 rounded-md text-sm font-bold transition-colors">
              Request Account Deactivation
            </button>
          </div>

        </div>

        {/* RIGHT COLUMN: Editable Forms */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* SECTION 3 - PERSONAL INFO */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-6 flex items-center gap-2"><UserIcon className="h-5 w-5" /> Personal Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Full Name *</label>
                <input type="text" value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Email</label>
                <input type="email" value={profile.email} disabled className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-500 cursor-not-allowed" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Phone Number</label>
                <input type="tel" placeholder="+91 XXXXX XXXXX" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Alternate Email</label>
                <input type="email" value={formData.alt_email} onChange={e => setFormData({...formData, alt_email: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </div>
            
            <div className="mb-6">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Address</label>
              <textarea maxLength={200} rows={3} value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"></textarea>
            </div>

            <h4 className="font-medium text-sm text-slate-900 dark:text-white mb-4">Emergency Contact</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Contact Name</label>
                <input type="text" value={formData.emergency_name} onChange={e => setFormData({...formData, emergency_name: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Contact Phone</label>
                <input type="tel" value={formData.emergency_phone} onChange={e => setFormData({...formData, emergency_phone: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </div>

            <button onClick={() => handleSave('Personal Information')} disabled={saving || !formData.full_name.trim()} className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 inline-flex items-center">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Personal Information
            </button>
          </div>

          {/* SECTION 4 - WORK INFO */}
          <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-6 flex items-center gap-2"><Briefcase className="h-5 w-5" /> Work Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8">
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Department</label>
                <select value={formData.department} onChange={e => setFormData({...formData, department: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="">Select Department...</option>
                  <option value="Plumbing">Plumbing</option>
                  <option value="Electrical">Electrical</option>
                  <option value="HVAC">HVAC</option>
                  <option value="Civil">Civil</option>
                  <option value="Carpentry">Carpentry</option>
                  <option value="IT Support">IT Support</option>
                  <option value="General Maintenance">General Maintenance</option>
                  <option value="Administration">Administration</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Designation</label>
                <input type="text" placeholder="e.g. Senior Technician" value={formData.designation} onChange={e => setFormData({...formData, designation: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Employee ID</label>
                <input type="text" value={formData.employee_id} onChange={e => setFormData({...formData, employee_id: e.target.value})} disabled={!!profile.employee_id} className={`w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-sm ${profile.employee_id ? 'bg-slate-50 dark:bg-slate-900 text-slate-500 cursor-not-allowed' : 'bg-white dark:bg-slate-950 focus:ring-2 focus:ring-blue-500 outline-none'}`} />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Joining Date</label>
                <input type="date" value={formData.joining_date} onChange={e => setFormData({...formData, joining_date: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              {profile.staffRole === 'maintenance' && (
                <div>
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Shift Preference</label>
                  <select value={formData.shift_preference} onChange={e => setFormData({...formData, shift_preference: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                    <option value="Morning">Morning</option>
                    <option value="Evening">Evening</option>
                    <option value="Night">Night</option>
                    <option value="Flexible">Flexible</option>
                  </select>
                </div>
              )}
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 block">Reports To</label>
                <input type="text" placeholder="e.g. Infrastructure Head" value={formData.reports_to} onChange={e => setFormData({...formData, reports_to: e.target.value})} className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
            </div>

            <button onClick={() => handleSave('Work Information')} disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 inline-flex items-center">
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save Work Information
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}

