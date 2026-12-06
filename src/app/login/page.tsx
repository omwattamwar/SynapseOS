"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { Activity, ArrowLeft, Loader2 } from "lucide-react";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { establishServerSession } from "@/lib/client-auth";

function formatAuthError(error: unknown): string {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : "";

  switch (code) {
    case "auth/invalid-email":
    case "auth/missing-email":
      return "Please enter a valid email address.";
    case "auth/missing-password":
      return "Please enter your password.";
    case "auth/user-disabled":
      return "Your account has been disabled. Please contact an administrator.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Authentication. Please check your connection and try again.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    default:
      return error instanceof Error
        ? error.message
        : "Sign in failed. Please try again.";
  }
}

function LoginFormContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialMessage = searchParams.get("message");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(initialMessage);
  const [isSuccess, setIsSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setIsSuccess(false);
      setMessage("Please enter both email and password.");
      return;
    }

    setSubmitting(true);
    setMessage(null);
    setIsSuccess(false);

    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      const sessionRes = await establishServerSession(cred.user);

      if (!sessionRes.ok) {
        if (
          sessionRes.code === "ACCOUNT_DISABLED" ||
          sessionRes.code === "PROFILE_NOT_FOUND"
        ) {
          await signOut(auth).catch(() => {});
        }
        setMessage(sessionRes.error || "Failed to sign in.");
        setSubmitting(false);
        return;
      }

      router.push(sessionRes.destination || "/dashboard");
      router.refresh();
    } catch (err) {
      setMessage(formatAuthError(err));
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setIsSuccess(false);
      setMessage("Please enter your email address first to reset your password.");
      return;
    }

    setResetting(true);
    setMessage(null);
    setIsSuccess(false);

    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setIsSuccess(true);
      setMessage("Password reset email sent. Please check your inbox.");
    } catch (err) {
      setIsSuccess(false);
      setMessage(
        "Could not send password reset email: " + formatAuthError(err)
      );
    } finally {
      setResetting(false);
    }
  };

  const activeMessage = message ?? initialMessage;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden max-w-[460px] mx-auto w-full">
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
          Sign in to SynapseOS
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
          Access your portal (Student, Maintenance Staff, or Administrator)
        </p>
      </div>

      <div className="p-6 sm:p-8">
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. user@vit.edu"
              className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Password
              </label>
              <button
                type="button"
                onClick={handleResetPassword}
                disabled={resetting || submitting}
                className="text-xs text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300 font-medium disabled:opacity-50"
              >
                {resetting ? "Sending..." : "Forgot password?"}
              </button>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors mt-2 disabled:opacity-60"
          >
            {submitting ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing In...
              </span>
            ) : (
              "Sign In to Portal"
            )}
          </button>

          {activeMessage && (
            <div
              className={`mt-4 rounded-md p-3 border ${
                isSuccess
                  ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-900/50"
                  : "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-900/50"
              }`}
            >
              <p
                className={`text-sm font-medium text-center ${
                  isSuccess
                    ? "text-emerald-800 dark:text-emerald-300"
                    : "text-amber-800 dark:text-amber-400"
                }`}
              >
                {activeMessage}
              </p>
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 font-medium">
              Don&apos;t have an account yet?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Link
                href="/signup?tab=user"
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 text-center transition-colors"
              >
                Report an Issue
              </Link>
              <Link
                href="/signup?tab=staff"
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 text-center transition-colors"
              >
                Handle Issues
              </Link>
            </div>
            <div className="text-center pt-1">
              <Link
                href="/"
                className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
              >
                Return to Home Page
              </Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <Suspense
        fallback={
          <div className="h-[440px] w-full max-w-[460px] bg-white dark:bg-slate-900 rounded-xl animate-pulse border border-slate-200 dark:border-slate-800"></div>
        }
      >
        <LoginFormContent />
      </Suspense>
    </div>
  );
}
