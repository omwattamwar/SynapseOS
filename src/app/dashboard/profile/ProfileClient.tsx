"use client"

import { useState, useEffect } from "react"
import { auth, db } from "@/lib/firebase"
import { doc, getDoc, setDoc, collection, query, where, getDocs, updateDoc, serverTimestamp } from "firebase/firestore"
import { sendPasswordResetEmail } from "firebase/auth"
import { clientLogout } from "@/lib/client-auth"
import { User, Mail, Phone, Building2, Bell, Smartphone, Send, Lock, Loader2, CheckCircle, AlertTriangle, GraduationCap, Shield, LogOut, Camera } from "lucide-react"

export default function ProfileClient({ uid }: { uid: string }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profile, setProfile] = useState<any>(null)
  const [stats, setStats] = useState({ total: 0, resolved: 0, pending: 0, trustScore: 0 })
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: "student",
    department: "",
    phone: "",
    gender: "",
    year: "",
    division: "",
    roll_number: "",
    emergency_contact: "",
    bio: "",
    designation: "",
    cabin_number: "",
    preferences: { email: true, sms: false, push: true }
  })

  useEffect(() => {
    async function loadData() {
      if (!uid) {
        setError("Authentication required")
        setLoading(false)
        return
      }

      try {
        const docRef = doc(db, 'profiles', uid);
        const docSnap = await getDoc(docRef);
        let profileData;

        if (!docSnap.exists()) {
          profileData = {
            uid: uid,
            email: auth.currentUser?.email || "",
            full_name: "Student Name",
            accountType: "user",
            userType: "student",
            role: "student",
            campusCoins: 0,
            trustScore: 70,
            disabled: false,
            department: "",
            phone: "",
            gender: "",
            year: "",
            division: "",
            roll_number: "",
            emergency_contact: "",
            bio: "",
            preferences: { email: true, sms: false, push: true },
            profile_completion: 40,
            created_at: new Date().toISOString()
          }
          await setDoc(docRef, profileData);
        } else {
          profileData = docSnap.data();
        }
        
        setProfile(profileData);
        setFormData({
          full_name: profileData.full_name || "",
          email: profileData.email || "",
          role: profileData.role || "student",
          department: profileData.department || "",
          phone: profileData.phone || "",
          gender: profileData.gender || "",
          year: profileData.year || "",
          division: profileData.division || "",
          roll_number: profileData.roll_number || "",
          emergency_contact: profileData.emergency_contact || "",
          bio: profileData.bio || "",
          designation: profileData.designation || "",
          cabin_number: profileData.cabin_number || "",
          preferences: profileData.preferences || { email: true, sms: false, push: true }
        });

        // Fetch Stats
        const q1 = query(collection(db, 'complaints'), where('user_id', '==', uid));
        let complaintsSnap = await getDocs(q1);
        
        if (complaintsSnap.empty) {
            const q2 = query(collection(db, 'complaints'), where('user_id', '==', uid));
            complaintsSnap = await getDocs(q2);
        }

        const complaints = complaintsSnap.docs.map(d => d.data());
        const total = complaints.length;
        const resolved = complaints.filter(c => c.status?.toLowerCase() === 'resolved' || c.status?.toLowerCase() === 'verified').length;
        const pending = complaints.filter(c => c.status === 'open' || c.status === 'assigned' || c.status === 'in_progress').length;
        
        // Read actual trustScore and coins from profile or default
        const trustScore = profileData.trustScore ?? 70;
        const campusCoins = profileData.campusCoins ?? 0;
        
        setStats({ total, resolved, pending, trustScore, campusCoins } as any);
        setLoading(false);

      } catch (err: any) {
        console.error("Profile fetch error:", err);
        setError("Failed to load profile data. " + err.message)
        setLoading(false)
      }
    }

    loadData();
  }, [uid])

  const calculateCompletion = () => {
    let score = 40;
    if (formData.phone) score += 10;
    if (formData.gender) score += 10;
    if (formData.department) score += 10;
    if (formData.year || formData.designation) score += 10;
    if (formData.roll_number || formData.cabin_number) score += 10;
    if (formData.emergency_contact) score += 10;
    return Math.min(score, 100);
  }

  const completionScore = calculateCompletion();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid) return;
    
    setSaving(true);
    setSuccess("");
    setError("");
    
    try {
      const updatePayload = {
        full_name: formData.full_name,
        department: formData.department,
        phone: formData.phone,
        gender: formData.gender,
        year: formData.year,
        division: formData.division,
        roll_number: formData.roll_number,
        emergency_contact: formData.emergency_contact,
        bio: formData.bio,
        designation: formData.designation,
        cabin_number: formData.cabin_number,
        preferences: formData.preferences,
        profile_completion: calculateCompletion()
      };
      
      await updateDoc(doc(db, 'profiles', profile.uid), updatePayload);
      setSuccess("Profile updated successfully!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: any) {
      setError("Failed to update profile: " + err.message);
    }
    setSaving(false);
  }

  const handleResetPassword = async () => {
    if (!profile?.email) return;
    try {
      await sendPasswordResetEmail(auth, profile.email);
      setSuccess("Password reset email sent!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: any) {
      setError("Failed to send reset email: " + err.message);
    }
  }

  const handleLogout = async () => {
    await clientLogout();
  }

  const handlePrefToggle = (key: keyof typeof formData.preferences) => {
    setFormData(prev => ({
      ...prev,
      preferences: { ...prev.preferences, [key]: !prev.preferences[key] }
    }))
  }

  const getInitials = (name: string) => {
    return name?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U'
  }

  const getCreatedAtDate = () => {
    if (!profile?.created_at) return "Recently";
    // Check if it's a Firestore timestamp
    if (profile.created_at.toDate) {
      return profile.created_at.toDate().toLocaleDateString();
    }
    // Check if string or number
    return new Date(profile.created_at).toLocaleDateString();
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="bg-white dark:bg-slate-900 rounded-xl p-8 border border-slate-200 dark:border-slate-800 flex items-center gap-6">
          <div className="h-24 w-24 rounded-full bg-slate-200 dark:bg-slate-800"></div>
          <div className="space-y-3 flex-1">
            <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3"></div>
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
            <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-full w-20"></div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[1,2,3,4].map(i => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/2"></div>
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
            </div>
          ))}
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl p-8 border border-slate-200 dark:border-slate-800 space-y-6">
          <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
             <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
             <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
             <div className="h-10 bg-slate-200 dark:bg-slate-800 rounded"></div>
          </div>
        </div>
      </div>
    )
  }

  if (error && !profile) {
    return (
      <div className="max-w-4xl mx-auto mt-12 bg-red-50 dark:bg-red-900/30 p-8 rounded-xl border border-red-200 dark:border-red-800 text-center">
        <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-red-800 dark:text-red-400 mb-2">Error Loading Profile</h2>
        <p className="text-red-600 dark:text-red-300">{error}</p>
        <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-500">Retry</button>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      
      {/* Toast Messages */}
      {success && (
        <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 rounded-md p-4 flex items-center">
          <CheckCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mr-3" />
          <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">{success}</p>
        </div>
      )}
      {error && profile && (
        <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-md p-4 flex items-center">
          <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 mr-3" />
          <p className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>
        </div>
      )}

      {/* TWO-COLUMN LAYOUT ON DESKTOP */}
      
      {/* TRUST SCORE & COINS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white dark:bg-slate-900 shadow-sm border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Reporter Trust Score</h3>
          <div className="flex items-center gap-6">
            <div className={`h-20 w-20 flex items-center justify-center rounded-full text-2xl font-bold border-4 ${
              (stats.trustScore) >= 90 ? 'border-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400' :
              (stats.trustScore) >= 70 ? 'border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400' :
              (stats.trustScore) >= 40 ? 'border-yellow-500 text-yellow-600 bg-yellow-50 dark:bg-yellow-900/20 dark:text-yellow-400' :
              'border-red-500 text-red-600 bg-red-50 dark:bg-red-900/20 dark:text-red-400'
            }`}>
              {stats.trustScore}
            </div>
            <div className="flex-1 max-w-md">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">Higher trust unlocks faster complaint processing and full points.</p>
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full ${
                    (stats.trustScore) >= 90 ? 'bg-emerald-500' :
                    (stats.trustScore) >= 70 ? 'bg-blue-500' :
                    (stats.trustScore) >= 40 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${stats.trustScore}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl p-6 text-white shadow-sm flex flex-col justify-center">
          <h3 className="text-sm font-semibold text-amber-100 uppercase tracking-wider mb-2">Campus Coins Balance</h3>
          <div className="text-5xl font-extrabold tracking-tight mb-2">
            {(stats as any).campusCoins} <span className="text-2xl font-medium text-amber-200">CC</span>
          </div>
          <p className="text-sm text-amber-100 mb-4">Earn coins by reporting real issues and verify fixes.</p>
          <a href="/dashboard/rewards" className="inline-flex w-fit items-center justify-center rounded-lg bg-white/20 hover:bg-white/30 px-4 py-2 text-sm font-semibold text-white transition-colors border border-white/20">
            View Rewards Catalog
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* LEFT COLUMN: Identity & Stats */}
        <div className="lg:col-span-4 space-y-8">
          
          {/* SECTION 1: IDENTITY HEADER */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-24 bg-blue-600/10 dark:bg-blue-600/20"></div>
            <div className="relative mx-auto mt-4 h-24 w-24 rounded-full bg-blue-100 dark:bg-blue-900/50 flex flex-shrink-0 items-center justify-center border-4 border-white dark:border-slate-900 shadow-sm group">
              <span className="text-3xl font-bold text-blue-600 dark:text-blue-400">{getInitials(profile?.full_name)}</span>
              <button className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="h-6 w-6 text-white" />
              </button>
            </div>
            
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">{profile?.full_name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{profile?.email}</p>
            
            <div className="mt-3 flex items-center justify-center gap-2">
              <span className="inline-flex items-center rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 capitalize">
                {profile?.role || 'student'}
              </span>
              <span className="text-xs text-slate-500">Member since {getCreatedAtDate()}</span>
            </div>

            <div className="mt-6 text-left">
              <div className="flex justify-between items-center mb-1 text-sm font-medium">
                <span className="text-slate-700 dark:text-slate-300">Profile Completion</span>
                <span className="text-blue-600 dark:text-blue-400">{completionScore}%</span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2">
                <div className="bg-blue-600 h-2 rounded-full transition-all duration-500" style={{ width: `${completionScore}%` }}></div>
              </div>
              {completionScore < 100 && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                  Complete your profile to get better AI responses.
                </p>
              )}
            </div>
          </div>

          {/* SECTION 2: COMPLAINT STATS */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-slate-500" /> Complaint Activity
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-px bg-slate-200 dark:bg-slate-800">
              <div className="bg-white dark:bg-slate-900 p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">My Complaints</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stats.total}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Resolved</p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-500 mt-1">{stats.resolved}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">In Progress</p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-500 mt-1">{stats.pending}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Trust Score</p>
                <p className="text-2xl font-bold text-blue-600 dark:text-blue-500 mt-1">{stats.total > 0 ? `${stats.trustScore}%` : '—'}</p>
              </div>
            </div>
          </div>

          {/* SECTION 6: ACCOUNT SECURITY */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
              <Shield className="h-4 w-4 text-slate-500" /> Account Security
            </h2>
            <div className="space-y-3">
              <button type="button" onClick={handleResetPassword} className="w-full flex items-center justify-center gap-2 rounded-md bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-900 dark:text-white ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                <Lock className="h-4 w-4 text-slate-500" /> Send Password Reset
              </button>
              <button type="button" onClick={handleLogout} className="w-full flex items-center justify-center gap-2 rounded-md bg-red-50 dark:bg-red-900/20 px-4 py-2 text-sm font-semibold text-red-700 dark:text-red-400 ring-1 ring-inset ring-red-200 dark:ring-red-800/30 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors">
                <LogOut className="h-4 w-4" /> Log Out
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Forms */}
        <div className="lg:col-span-8">
          <form onSubmit={handleSave} className="space-y-8">
            
            {/* SECTION 3: PERSONAL INFORMATION */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="h-4 w-4 text-slate-500" /> Personal Information
                </h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                    <input type="text" required value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
                    <input type="tel" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm" placeholder="+1 (555) 000-0000" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Gender</label>
                    <select value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm">
                      <option value="">Select Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Emergency Contact</label>
                    <input type="tel" value={formData.emergency_contact} onChange={e => setFormData({...formData, emergency_contact: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm" placeholder="Name & Phone" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Bio</label>
                    <textarea value={formData.bio} onChange={e => setFormData({...formData, bio: e.target.value})} maxLength={200} rows={3} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm placeholder:text-slate-400" placeholder="A short bio about yourself..." />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 4: ACADEMIC INFORMATION */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-slate-500" /> Academic Information
                </h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                    <select value={formData.department} onChange={e => setFormData({...formData, department: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm">
                      <option value="">Select Department</option>
                      <option value="Computer Engineering">Computer Engineering</option>
                      <option value="IT">IT</option>
                      <option value="E&TC">E&TC</option>
                      <option value="Mechanical">Mechanical</option>
                      <option value="Civil">Civil</option>
                      <option value="Instrumentation">Instrumentation</option>
                      <option value="AI & Data Science">AI & Data Science</option>
                    </select>
                  </div>
                  
                  {formData.role === 'student' || profile?.role === 'STUDENT' ? (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Year</label>
                        <select value={formData.year} onChange={e => setFormData({...formData, year: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm">
                          <option value="">Select Year</option>
                          <option value="1st">1st Year</option>
                          <option value="2nd">2nd Year</option>
                          <option value="3rd">3rd Year</option>
                          <option value="4th">4th Year</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Division</label>
                        <select value={formData.division} onChange={e => setFormData({...formData, division: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm">
                          <option value="">Select Division</option>
                          <option value="A">A</option>
                          <option value="B">B</option>
                          <option value="C">C</option>
                          <option value="D">D</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Roll Number</label>
                        <input type="text" value={formData.roll_number} onChange={e => setFormData({...formData, roll_number: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm" />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Designation</label>
                        <select value={formData.designation} onChange={e => setFormData({...formData, designation: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm">
                          <option value="">Select Designation</option>
                          <option value="Professor">Professor</option>
                          <option value="Associate Professor">Associate Professor</option>
                          <option value="Assistant Professor">Assistant Professor</option>
                          <option value="Lab Assistant">Lab Assistant</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Cabin Number</label>
                        <input type="text" value={formData.cabin_number} onChange={e => setFormData({...formData, cabin_number: e.target.value})} className="block w-full rounded-md border-0 py-2 px-3 text-slate-900 dark:text-white dark:bg-slate-950 shadow-sm ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:ring-2 focus:ring-blue-600 sm:text-sm" />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* SECTION 5: NOTIFICATIONS */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
               <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bell className="h-4 w-4 text-slate-500" /> Notifications
                </h2>
              </div>
              <div className="p-6 space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-50 dark:bg-blue-900/30 p-2 rounded-lg"><Mail className="h-5 w-5 text-blue-600 dark:text-blue-400" /></div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">Email</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Updates on your tickets</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => handlePrefToggle('email')} className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${formData.preferences.email ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formData.preferences.email ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-emerald-50 dark:bg-emerald-900/30 p-2 rounded-lg"><Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /></div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">SMS</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Urgent alerts</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => handlePrefToggle('sms')} className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${formData.preferences.sms ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formData.preferences.sms ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-amber-50 dark:bg-amber-900/30 p-2 rounded-lg"><Send className="h-5 w-5 text-amber-600 dark:text-amber-400" /></div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">Push</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">In-app notifications</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => handlePrefToggle('push')} className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${formData.preferences.push ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'}`}>
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${formData.preferences.push ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            </div>

            {/* SAVE BUTTON */}
            <div className="flex justify-end pt-4 border-t border-slate-200 dark:border-slate-800">
              <button type="submit" disabled={saving} className="inline-flex justify-center items-center rounded-md bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50 transition-all">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save All Changes
              </button>
            </div>
            
          </form>
        </div>
      </div>
    </div>
  )
}

