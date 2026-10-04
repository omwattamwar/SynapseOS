"use client";

import Link from "next/link";
import { signupUser, signupStaff } from "../login/actions";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, useEffect } from "react";
import { Activity, ShieldAlert, User, ArrowLeft, KeyRound, Building2, Wrench } from "lucide-react";

function SignupFormContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "staff" ? "staff" : "user";
  const initialRole = searchParams.get("role") === "admin" ? "admin" : "maintenance";
  const message = searchParams.get("message");

  const [activeTab, setActiveTab] = useState<"user" | "staff">(initialTab);
  const [userType, setUserType] = useState<"student" | "faculty">("student");
  const [staffRole, setStaffRole] = useState<"maintenance" | "admin">(initialRole);

  useEffect(() => {
    if (searchParams.get("tab") === "staff") {
      setActiveTab("staff");
    }
    if (searchParams.get("role") === "admin") {
      setStaffRole("admin");
    } else if (searchParams.get("role") === "maintenance") {
      setStaffRole("maintenance");
    }
  }, [searchParams]);

  const academicDepts = [
    "Computer Engineering",
    "Information Technology",
    "Electronics & Telecommunication",
    "Mechanical Engineering",
    "Civil Engineering",
    "Instrumentation Engineering",
    "Artificial Intelligence & Data Science",
    "Other"
  ];

  const maintenanceDepts = [
    "General Maintenance",
    "Electrical",
    "Plumbing",
    "HVAC",
    "Carpentry",
    "Campus Security",
    "IT Support"
  ];

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden max-w-[540px] mx-auto w-full">
      {/* Header with Home Navigation */}
      <div className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col items-center relative">
        <Link 
          href="/" 
          className="absolute left-6 top-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Home
        </Link>
        <Link href="/" className="bg-blue-600 p-3 rounded-xl mb-4 shadow-lg shadow-blue-500/20 hover:scale-105 transition-transform flex items-center justify-center">
          <Activity className="h-6 w-6 text-white" />
        </Link>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white text-center">Create SynapseOS Account</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">Select your account portal below to get started</p>
      </div>

      {/* Primary Mode Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setActiveTab("user")}
          className={`flex-1 py-4 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            activeTab === "user" 
              ? "text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-900/10" 
              : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
          }`}
        >
          <User className="h-4 w-4" />
          Report an Issue (Student / Faculty)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("staff")}
          className={`flex-1 py-4 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
            activeTab === "staff" 
              ? "text-amber-600 dark:text-amber-400 border-b-2 border-amber-600 dark:border-amber-400 bg-amber-50/50 dark:bg-amber-900/10" 
              : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          Handle Issues (Staff / Admin)
        </button>
      </div>

      <div className="p-6 sm:p-8">
        {activeTab === "user" ? (
          /* ── STUDENT / FACULTY SIGNUP FORM ── */
          <form action={signupUser} className="space-y-4 animate-in fade-in duration-200">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input 
                name="full_name" 
                type="text" 
                required 
                placeholder="e.g. Alex Johnson"
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm" 
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                College / Institutional Email
              </label>
              <input 
                name="email" 
                type="email" 
                required 
                placeholder="e.g. student@vit.edu"
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm" 
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input 
                  name="password" 
                  type="password" 
                  required 
                  minLength={6} 
                  placeholder="Min 6 characters"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password
                </label>
                <input 
                  name="confirm_password" 
                  type="password" 
                  required 
                  minLength={6} 
                  placeholder="Re-enter password"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm" 
                />
              </div>
            </div>

            <div className="flex items-center gap-4 py-2 border-y border-slate-100 dark:border-slate-800">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">Identity:</span>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-900 dark:text-slate-200">
                  <input 
                    type="radio" 
                    name="userType" 
                    value="student" 
                    checked={userType === "student"} 
                    onChange={() => setUserType("student")} 
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300" 
                  />
                  Student
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-900 dark:text-slate-200">
                  <input 
                    type="radio" 
                    name="userType" 
                    value="faculty" 
                    checked={userType === "faculty"} 
                    onChange={() => setUserType("faculty")} 
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300" 
                  />
                  Faculty
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Academic Department
              </label>
              <select 
                name="department" 
                required 
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
              >
                <option value="">Select your department</option>
                {academicDepts.map(dept => <option key={dept} value={dept}>{dept}</option>)}
              </select>
            </div>

            {message && activeTab === "user" && (
              <div className="rounded-md bg-red-50 dark:bg-red-900/20 p-3 border border-red-200 dark:border-red-900/50">
                <p className="text-sm text-red-600 dark:text-red-400 font-medium text-center">{message}</p>
              </div>
            )}

            <div className="pt-2">
              <button 
                type="submit" 
                className="w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
              >
                Register as Student / Faculty
              </button>
              <p className="text-xs text-center text-slate-500 mt-2">Enables submitting complaints, photo verification, and SLA tracking.</p>
            </div>
          </form>
        ) : (
          /* ── HANDLE ISSUES: MAINTENANCE STAFF & ADMINISTRATOR FORM ── */
          <form action={signupStaff} className="space-y-4 animate-in fade-in duration-200">
            {/* Role Switcher */}
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                Operational Role
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStaffRole("maintenance")}
                  className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-all ${
                    staffRole === "maintenance"
                      ? "border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <Wrench className={`h-4 w-4 mt-0.5 ${staffRole === "maintenance" ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Maintenance Staff</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Resolve jobs & verify repairs</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStaffRole("admin")}
                  className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-all ${
                    staffRole === "admin"
                      ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/20 ring-1 ring-indigo-500"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <Building2 className={`h-4 w-4 mt-0.5 ${staffRole === "admin" ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`} />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Administrator</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Command center & oversight</div>
                  </div>
                </button>
              </div>
              <input type="hidden" name="staffRole" value={staffRole} />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input 
                name="full_name" 
                type="text" 
                required 
                placeholder="e.g. John Doe"
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Staff Email
              </label>
              <input 
                name="email" 
                type="email" 
                required 
                placeholder={staffRole === "admin" ? "e.g. admin@vit.edu" : "e.g. technician@vit.edu"}
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input 
                  name="password" 
                  type="password" 
                  required 
                  minLength={6} 
                  placeholder="Min 6 chars"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password
                </label>
                <input 
                  name="confirm_password" 
                  type="password" 
                  required 
                  minLength={6} 
                  placeholder="Re-enter password"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
                />
              </div>
            </div>

            {/* Department field: ONLY shown for Maintenance Staff */}
            {staffRole === "maintenance" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Maintenance Department
                </label>
                <select 
                  name="department" 
                  required 
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm"
                >
                  <option value="">Select maintenance department</option>
                  {maintenanceDepts.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                </select>
                <p className="mt-1 text-xs text-slate-500">Specifies your area for automated job dispatch</p>
              </div>
            )}

            {/* Access Code & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                  {staffRole === "maintenance" ? "Staff Access Code (Optional)" : "Administrator Code (Optional)"}
                </label>
                <input 
                  name="accessCode" 
                  type="password" 
                  placeholder="Optional — leave blank if not provided"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Optional — leave blank if you don&apos;t have one.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Phone Number <span className="text-slate-400">(Optional)</span>
                </label>
                <input 
                  name="phone" 
                  type="tel" 
                  placeholder="e.g. +91 9876543210"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm" 
                />
              </div>
            </div>

            {message && activeTab === "staff" && (
              <div className="rounded-md bg-red-50 dark:bg-red-900/20 p-3 border border-red-200 dark:border-red-900/50">
                <p className="text-sm text-red-600 dark:text-red-400 font-medium text-center">{message}</p>
              </div>
            )}

            <div className="pt-2">
              <button 
                type="submit" 
                className={`w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white transition-colors ${
                  staffRole === "admin" 
                    ? "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500" 
                    : "bg-amber-600 hover:bg-amber-700 focus:ring-amber-500"
                }`}
              >
                {staffRole === "admin" ? "Register as Administrator" : "Register as Maintenance Staff"}
              </button>
              <p className="text-xs text-center text-slate-500 mt-2">
                {staffRole === "admin" ? "Provides command center access, Digital Twin, and triage controls." : "Provides job dispatch notifications, repair verification, and history logs."}
              </p>
            </div>
          </form>
        )}

        {/* Footer Navigation */}
        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row gap-3">
            <Link 
              href="/login" 
              className="flex-1 py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-300 text-center transition-colors"
            >
              Already have an account? Sign In
            </Link>
            <Link 
              href="/" 
              className="flex-1 py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-300 text-center transition-colors"
            >
              Return to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 py-12">
      <Suspense fallback={<div className="h-[600px] w-full max-w-[540px] mx-auto bg-white dark:bg-slate-900 rounded-xl animate-pulse border border-slate-200 dark:border-slate-800"></div>}>
        <SignupFormContent />
      </Suspense>
    </div>
  );
}
