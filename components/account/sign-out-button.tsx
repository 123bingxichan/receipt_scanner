"use client";

import { useState } from "react";
import { authRequest, leaveTo } from "@/lib/client/auth";

export function SignOutButton() {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <button
      type="button"
      className="btn"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        try {
          await authRequest("sign-out");
          leaveTo("/sign-in");
        } catch {
          setState("failed");
        }
      }}
    >
      {state === "busy" ? "Signing out…" : state === "failed" ? "Couldn't sign out. Try again" : "Sign out"}
    </button>
  );
}
