"use client";

import { signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

export interface SessionEstablishResult {
  ok: boolean;
  destination?: string;
  code?: string;
  error?: string;
}

export async function establishServerSession(
  user: User
): Promise<SessionEstablishResult> {
  const idToken = await user.getIdToken(true);
  const res = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    destination?: string;
    code?: string;
    error?: string;
  };

  if (!res.ok) {
    return {
      ok: false,
      code: data.code,
      error: data.error || "Failed to establish authenticated session.",
    };
  }

  return {
    ok: true,
    destination: data.destination || "/dashboard",
  };
}

export async function clientLogout(redirectTo = "/login"): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore client signOut errors during cleanup
  }

  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Ignore network errors during logout
  }

  if (typeof window !== "undefined") {
    window.location.href = redirectTo;
  }
}

export async function getClientAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) return {};
  try {
    const token = await currentUser.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}
