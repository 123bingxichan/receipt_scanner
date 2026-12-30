"use client";

import { useEffect, useState } from "react";
import { refreshSession } from "@/lib/client/auth";

/**
 * Things every page needs in the installed app: a notice when the phone is offline, the small service
 * worker that shows an offline page, and a daily renewal of the session so an app in use stays signed in.
 */
export function AppShellEffects() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    if (!/^\/(sign-|forgot-|set-)/.test(window.location.pathname)) {
      void refreshSession();
    }
  }, []);

  if (!offline) return null;
  return (
    <div className="offline-bar" role="status">
      You&rsquo;re offline. Scanning and saving need a connection.
    </div>
  );
}
