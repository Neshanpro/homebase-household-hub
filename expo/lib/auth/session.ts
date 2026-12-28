import type { AuthFailure, AuthProvider, AuthResult, AuthStatus, AuthUser, SignUpDetails } from "./types";

export interface SessionState {
  status: AuthStatus;
  user: AuthUser | null;
  /** Set when a session ended by itself, so the sign-in screen can say why the person is back there. */
  expired: boolean;
  /** The address a verification email was really sent to. Set only by a sign-up the service accepted. */
  pendingEmail: string | null;
  /** Why restoring the session failed, when it did. */
  problem: AuthFailure | null;
}

/**
 * Holds where the account stands and passes requests to the provider. It only ever becomes "authenticated" from
 * a user the provider returned, and it keeps no password: one is handed to the provider and then forgotten.
 */
export function createSession(provider: AuthProvider) {
  let state: SessionState = { status: "loading", user: null, expired: false, pendingEmail: null, problem: null };
  const listeners = new Set<() => void>();
  const put = (next: Partial<SessionState>) => {
    state = { ...state, ...next };
    for (const notify of listeners) notify();
  };

  provider.onSessionExpired(() => put({ status: "unauthenticated", user: null, expired: true }));

  return {
    configured: provider.configured,
    get: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    async restore(): Promise<void> {
      put({ status: "loading", problem: null });
      let r: AuthResult<AuthUser | null>;
      try {
        r = await provider.restoreSession();
      } catch {
        r = { ok: false, reason: "error" };
      }
      if (!r.ok) return put(r.reason === "expired" ? { status: "unauthenticated", user: null, expired: true } : { status: "error", user: null, problem: r.reason });
      put(r.value ? { status: "authenticated", user: r.value, expired: false } : { status: "unauthenticated", user: null });
    },
    async signIn(email: string, password: string): Promise<AuthResult<AuthUser>> {
      const r = await provider.signIn(email.trim(), password).catch((): AuthResult<AuthUser> => ({ ok: false, reason: "error" }));
      if (r.ok) put({ status: "authenticated", user: r.value, expired: false, pendingEmail: null });
      else if (r.reason === "unverified") put({ pendingEmail: email.trim() });
      return r;
    },
    async signUp(details: SignUpDetails): Promise<AuthResult<{ email: string; needsVerification: boolean }>> {
      const r = await provider.signUp({ ...details, name: details.name.trim(), email: details.email.trim() }).catch((): AuthResult<{ email: string; needsVerification: boolean }> => ({ ok: false, reason: "error" }));
      // Signing up never signs anyone in by itself: the account is used once the provider returns a session.
      if (r.ok && r.value.needsVerification) put({ pendingEmail: r.value.email });
      return r;
    },
    async signOut(): Promise<AuthResult> {
      const r = await provider.signOut().catch((): AuthResult => ({ ok: false, reason: "error" }));
      if (r.ok) put({ status: "unauthenticated", user: null, expired: false, pendingEmail: null });
      return r;
    },
    requestPasswordReset(email: string): Promise<AuthResult> {
      return provider.requestPasswordReset(email.trim()).catch((): AuthResult => ({ ok: false, reason: "error" }));
    },
    resendVerification(): Promise<AuthResult> {
      if (!state.pendingEmail) return Promise.resolve({ ok: false, reason: "invalid" });
      return provider.resendVerification(state.pendingEmail).catch((): AuthResult => ({ ok: false, reason: "error" }));
    },
    /** The person has read why they were signed out. */
    acknowledgeExpired() {
      if (state.expired) put({ expired: false });
    },
  };
}

export type Session = ReturnType<typeof createSession>;
