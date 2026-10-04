"use client";

import Link from "next/link";
import { login, resetPassword } from "./actions";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Activity, ArrowLeft } from "lucide-react";

function LoginFormContent() {
  const searchParams = useSearchParams();
  const message = searchParams.get("message");

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden max-w-[460px] mx-auto w-full">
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
        <h2 className="text-xl font-bold text-slate-900 dark:text-white text-center">Sign in to SynapseOS</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center mt-1">
          Access your portal (Student, Maintenance Staff, or Administrator)
        </p>
      </div>

      <div className="p-6 sm:p-8">
        <form action={login} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              placeholder="e.g. user@vit.edu"
              className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <button 
                type="submit"
                formAction={resetPassword} 
                className="text-xs text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300 font-medium"
              >
                Forgot password?
              </button>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              required
              placeholder="Enter your password"
              className="block w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-slate-900 dark:text-white placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 sm:text-sm"
            />
          </div>
          
          <button
            type="submit"
            className="w-full h-11 flex justify-center items-center rounded-lg shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors mt-2"
          >
            Sign In to Portal
          </button>

          {message && (
            <div className="mt-4 rounded-md bg-amber-50 dark:bg-amber-900/20 p-3 border border-amber-200 dark:border-amber-900/50">
              <p className="text-sm text-amber-800 dark:text-amber-400 font-medium text-center">
                {message}
              </p>
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 font-medium">Don't have an account yet?</p>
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
      <Suspense fallback={<div className="h-[440px] w-full max-w-[460px] bg-white dark:bg-slate-900 rounded-xl animate-pulse border border-slate-200 dark:border-slate-800"></div>}>
        <LoginFormContent />
      </Suspense>
    </div>
  );
}
