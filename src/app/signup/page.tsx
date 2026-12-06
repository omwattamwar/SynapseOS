"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useState, useEffect } from "react";
import {
  Activity,
  ShieldAlert,
  User,
  ArrowLeft,
  KeyRound,
  Building2,
  Wrench,
  Loader2,
} from "lucide-react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { establishServerSession } from "@/lib/client-auth";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function extractFirebaseErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

function formatSignupError(err: unknown): string {
  const code = extractFirebaseErrorCode(err);
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please sign in.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password is too weak. Please choose at least 6 characters.";
    case "auth/operation-not-allowed":
      return "Email/Password authentication is disabled in Firebase Console. Please contact an administrator.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Authentication. Please try again.";
    case "permission-denied":
      return "Could not save your user profile because Firestore Security Rules rejected the write (permission-denied).";
    default:
      return err instanceof Error
        ? err.message
        : "Could not create account. Please try again.";
  }
}

async function resolveOrCreateBrowserAuthUser(
  email: string,
  password: string
): Promise<{ user: FirebaseUser; isNewlyCreated: boolean }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    return { user: cred.user, isNewlyCreated: true };
  } catch (err) {
    if (extractFirebaseErrorCode(err) === "auth/email-already-in-use") {
      try {
        const existingCred = await signInWithEmailAndPassword(
          auth,
          email,
          password
        );
        const existingProfile = await getDoc(
          doc(db, "profiles", existingCred.user.uid)
        );
        if (existingProfile.exists()) {
          await signOut(auth).catch(() => {});
          throw new Error(
            "An account with this email already exists. Please sign in."
          );
        }
        return { user: existingCred.user, isNewlyCreated: false };
      } catch (recErr) {
        if (
          recErr instanceof Error &&
          recErr.message.includes("already exists")
        ) {
          throw recErr;
        }
        const recCode = extractFirebaseErrorCode(recErr);
        if (recCode === "permission-denied") {
          throw recErr;
        }
        throw new Error(
          "An account with this email already exists. Please sign in or reset your password."
        );
      }
    }
    throw err;
  }
}

function SignupFormContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = searchParams.get("tab") === "staff" ? "staff" : "user";
  const initialRole =
    searchParams.get("role") === "admin" ? "admin" : "maintenance";
  const initialMessage = searchParams.get("message");

  const [activeTab, setActiveTab] = useState<"user" | "staff">(initialTab);
  const [userType, setUserType] = useState<"student" | "faculty">("student");
  const [staffRole, setStaffRole] = useState<"maintenance" | "admin">(
    initialRole
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialMessage
  );
  const [submitting, setSubmitting] = useState(false);

  // User form fields
  const [userFullName, setUserFullName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userConfirmPassword, setUserConfirmPassword] = useState("");
  const [userDepartment, setUserDepartment] = useState("");

  // Staff form fields
  const [staffFullName, setStaffFullName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffConfirmPassword, setStaffConfirmPassword] = useState("");
  const [staffDepartment, setStaffDepartment] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "staff") {
      setActiveTab("staff");
    } else if (tabParam === "user") {
      setActiveTab("user");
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
    "Other",
  ];

  const maintenanceDepts = [
    "General Maintenance",
    "Electrical",
    "Plumbing",
    "HVAC",
    "Carpentry",
    "Campus Security",
    "IT Support",
  ];

  const handleUserSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const fullName = userFullName.trim();
    const email = userEmail.trim();
    const dept = userDepartment.trim();

    if (fullName.length < 2) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (userPassword.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }
    if (userPassword !== userConfirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }
    if (!dept) {
      setErrorMessage("Please select your academic department.");
      return;
    }

    setSubmitting(true);
    let createdUser: FirebaseUser | null = null;
    let isNewlyCreated = false;

    try {
      const authRes = await resolveOrCreateBrowserAuthUser(email, userPassword);
      createdUser = authRes.user;
      isNewlyCreated = authRes.isNewlyCreated;

      await setDoc(doc(db, "profiles", createdUser.uid), {
        uid: createdUser.uid,
        full_name: fullName,
        email,
        accountType: "user",
        userType,
        role: userType,
        department: dept,
        campusCoins: 0,
        trustScore: 70,
        disabled: false,
        created_at: new Date().toISOString(),
        profile_completion: 50,
        emailVerified: false,
      });

      const sessionRes = await establishServerSession(createdUser);
      if (!sessionRes.ok) {
        throw new Error(sessionRes.error || "Failed to initialize session.");
      }

      router.push(sessionRes.destination || "/dashboard");
      router.refresh();
    } catch (err) {
      if (isNewlyCreated && createdUser) {
        await createdUser.delete().catch(() => {});
      }
      setErrorMessage(formatSignupError(err));
      setSubmitting(false);
    }
  };

  const handleStaffSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const fullName = staffFullName.trim();
    const email = staffEmail.trim();
    const dept = staffDepartment.trim();
    const code = accessCode.trim();

    if (fullName.length < 2) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (staffPassword.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }
    if (staffPassword !== staffConfirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }
    if (staffRole === "maintenance" && !dept) {
      setErrorMessage("Please select your maintenance department.");
      return;
    }
    if (!code) {
      setErrorMessage(
        staffRole === "admin"
          ? "Administrator Access Code is required to provision an administrator account."
          : "Staff Access Code is required to provision a maintenance account."
      );
      return;
    }

    setSubmitting(true);
    let createdUser: FirebaseUser | null = null;
    let isNewlyCreated = false;

    try {
      const authRes = await resolveOrCreateBrowserAuthUser(
        email,
        staffPassword
      );
      createdUser = authRes.user;
      isNewlyCreated = authRes.isNewlyCreated;

      const idToken = await createdUser.getIdToken(true);
      const res = await fetch("/api/auth/register-staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken,
          full_name: fullName,
          staffRole,
          department: dept,
          phone: phone.trim(),
          accessCode: code,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        destination?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Could not create staff account.");
      }

      router.push(data.destination || "/staff/dashboard");
      router.refresh();
    } catch (err) {
      if (isNewlyCreated && createdUser) {
        await createdUser.delete().catch(() => {});
      }
      setErrorMessage(formatSignupError(err));
      setSubmitting(false);
    }
  };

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
        <Link
          href="/"
          className="bg-blue-600 p-3 rounded-xl mb-4 shadow-lg shadow-blue-500/20 hover:scale-105 transition-transform flex items-center justify-center"
        >
          <Activity className="h-6 w-6 text-white" />
        </Link>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white text-center">
          Create SynapseOS Account
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
          Select your account portal below to get started
        </p>
      </div>

      {/* Primary Mode Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => {
            setActiveTab("user");
            setErrorMessage(null);
          }}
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
          onClick={() => {
            setActiveTab("staff");
            setErrorMessage(null);
          }}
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
          <form
            onSubmit={handleUserSignup}
            className="space-y-4 animate-in fade-in duration-200"
          >
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                name="full_name"
                type="text"
                required
                value={userFullName}
                onChange={(e) => setUserFullName(e.target.value)}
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
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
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
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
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
                  value={userConfirmPassword}
                  onChange={(e) => setUserConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 py-2 border-y border-slate-100 dark:border-slate-800">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Identity:
              </span>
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
                value={userDepartment}
                onChange={(e) => setUserDepartment(e.target.value)}
                className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
              >
                <option value="">Select your department</option>
                {academicDepts.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {errorMessage && (
              <div className="rounded-md bg-red-50 dark:bg-red-900/20 p-3 border border-red-200 dark:border-red-900/50">
                <p className="text-sm text-red-600 dark:text-red-400 font-medium text-center">
                  {errorMessage}
                </p>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Account...
                  </span>
                ) : (
                  "Register as Student / Faculty"
                )}
              </button>
              <p className="text-xs text-center text-slate-500 mt-2">
                Enables submitting complaints, photo verification, and SLA tracking.
              </p>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleStaffSignup}
            className="space-y-4 animate-in fade-in duration-200"
          >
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
                  <Wrench
                    className={`h-4 w-4 mt-0.5 ${
                      staffRole === "maintenance"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-400"
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Maintenance Staff
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Resolve jobs &amp; verify repairs
                    </div>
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
                  <Building2
                    className={`h-4 w-4 mt-0.5 ${
                      staffRole === "admin"
                        ? "text-indigo-600 dark:text-indigo-400"
                        : "text-slate-400"
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Administrator
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Command center &amp; oversight
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                name="full_name"
                type="text"
                required
                value={staffFullName}
                onChange={(e) => setStaffFullName(e.target.value)}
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
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder={
                  staffRole === "admin"
                    ? "e.g. admin@vit.edu"
                    : "e.g. technician@vit.edu"
                }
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
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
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
                  value={staffConfirmPassword}
                  onChange={(e) => setStaffConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm"
                />
              </div>
            </div>

            {staffRole === "maintenance" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Maintenance Department
                </label>
                <select
                  name="department"
                  required
                  value={staffDepartment}
                  onChange={(e) => setStaffDepartment(e.target.value)}
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm"
                >
                  <option value="">Select maintenance department</option>
                  {maintenanceDepts.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  Specifies your area for automated job dispatch
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                  {staffRole === "maintenance"
                    ? "Staff Access Code"
                    : "Administrator Access Code"}
                </label>
                <input
                  name="accessCode"
                  type="password"
                  required
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Enter authorized access code"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Required and verified server-side before provisioning.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Phone Number <span className="text-slate-400">(Optional)</span>
                </label>
                <input
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                  className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 sm:text-sm"
                />
              </div>
            </div>

            {errorMessage && (
              <div className="rounded-md bg-red-50 dark:bg-red-900/20 p-3 border border-red-200 dark:border-red-900/50">
                <p className="text-sm text-red-600 dark:text-red-400 font-medium text-center">
                  {errorMessage}
                </p>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className={`w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                  staffRole === "admin"
                    ? "bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500"
                    : "bg-amber-600 hover:bg-amber-700 focus:ring-amber-500"
                }`}
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Staff Account...
                  </span>
                ) : staffRole === "admin" ? (
                  "Register as Administrator"
                ) : (
                  "Register as Maintenance Staff"
                )}
              </button>
              <p className="text-xs text-center text-slate-500 mt-2">
                {staffRole === "admin"
                  ? "Provides command center access, Digital Twin, and triage controls."
                  : "Provides job dispatch notifications, repair verification, and history logs."}
              </p>
            </div>
          </form>
        )}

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
      <Suspense
        fallback={
          <div className="h-[600px] w-full max-w-[540px] mx-auto bg-white dark:bg-slate-900 rounded-xl animate-pulse border border-slate-200 dark:border-slate-800"></div>
        }
      >
        <SignupFormContent />
      </Suspense>
    </div>
  );
}
