import { useSyncExternalStore } from "react";

import { useStatus } from "@/lib/homebase/store";

import { notConfigured } from "./notConfigured";
import { createSession } from "./session";
import type { AppAuthStatus } from "./types";

/** The one account session of the app. A backend is connected by passing its provider here in place of `notConfigured`. */
export const auth = createSession(notConfigured);
void auth.restore();

/**
 * Where the person stands: loading, signed out, signed in, looking at the demo, or stuck on an error. The demo is
 * never an account: it is shown as "demo" and nothing in it is treated as signed in.
 */
export function useAuth() {
  const a = useSyncExternalStore(auth.subscribe, auth.get, auth.get);
  const saved = useStatus();
  const status: AppAuthStatus =
    saved.storage === "loading" || a.status === "loading"
      ? "loading"
      : saved.storage !== "ready"
        ? "error"
        : a.status === "authenticated"
          ? "authenticated"
          : saved.mode === "demo"
            ? "demo"
            : a.status;
  return { ...a, status, configured: auth.configured };
}
