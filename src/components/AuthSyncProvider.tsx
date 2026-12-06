"use client";

import { useEffect } from "react";
import { onAuthStateChanged, onIdTokenChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { clientLogout } from "@/lib/client-auth";

export function AuthSyncProvider({
  expectedUid,
  children,
}: {
  expectedUid?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        // Browser has no Firebase Auth token (e.g. legacy cookie or expired browser state).
        await clientLogout(
          "/login?message=" +
            encodeURIComponent("Your browser session expired. Please sign in again.")
        );
        return;
      }

      if (expectedUid && user.uid !== expectedUid) {
        // Browser Firebase user differs from server cookie -> synchronize server cookie
        try {
          const idToken = await user.getIdToken(true);
          const res = await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken }),
          });
          if (!res.ok) {
            await clientLogout(
              "/login?message=" +
                encodeURIComponent("Session mismatch detected. Please sign in again.")
            );
          } else {
            window.location.reload();
          }
        } catch {
          await clientLogout("/login");
        }
      }
    });

    const unsubToken = onIdTokenChanged(auth, async (user) => {
      if (!active || !user) return;
      try {
        await user.getIdToken();
      } catch {
        await clientLogout(
          "/login?message=" +
            encodeURIComponent("Authentication expired. Please sign in again.")
        );
      }
    });

    return () => {
      active = false;
      unsubAuth();
      unsubToken();
    };
  }, [expectedUid]);

  return <>{children}</>;
}
