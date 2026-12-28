import type { AuthProvider, AuthResult, AuthUser } from "./types";

declare const __DEV__: boolean | undefined;
declare const process: { env: Record<string, string | undefined> } | undefined;

/**
 * A stand-in account service for tests and development only. It keeps everything in memory, nothing on the phone,
 * and refuses to be made in a release build. The app never imports it: it ships the "not configured" provider.
 */
export function createMockAuth() {
  const dev = (typeof __DEV__ !== "undefined" && __DEV__) || (typeof process !== "undefined" && process.env.NODE_ENV === "test");
  if (!dev) throw new Error("The mock account service is for tests and development only.");

  const accounts = new Map<string, { user: AuthUser; password: string }>();
  let current: AuthUser | null = null;
  let reachable = true;
  const expiry = new Set<() => void>();
  const down = <T>(): AuthResult<T> => ({ ok: false, reason: "unavailable" });

  const provider: AuthProvider = {
    configured: true,
    async restoreSession() {
      return reachable ? { ok: true, value: current } : down();
    },
    async signIn(email, password) {
      if (!reachable) return down();
      const account = accounts.get(email.toLowerCase());
      if (!account || account.password !== password) return { ok: false, reason: "invalid" };
      if (!account.user.emailVerified) return { ok: false, reason: "unverified" };
      current = account.user;
      return { ok: true, value: current };
    },
    async signUp({ name, email, password }) {
      if (!reachable) return down();
      if (accounts.has(email.toLowerCase())) return { ok: false, reason: "invalid" };
      accounts.set(email.toLowerCase(), { user: { id: `mock-${accounts.size + 1}`, email, name, emailVerified: false }, password });
      return { ok: true, value: { email, needsVerification: true } };
    },
    async signOut() {
      if (!reachable) return down();
      current = null;
      return { ok: true, value: undefined };
    },
    async requestPasswordReset() {
      return reachable ? { ok: true, value: undefined } : down();
    },
    async resendVerification(email) {
      if (!reachable) return down();
      return accounts.has(email.toLowerCase()) ? { ok: true, value: undefined } : { ok: false, reason: "invalid" };
    },
    currentUser: () => current,
    onSessionExpired(listener) {
      expiry.add(listener);
      return () => {
        expiry.delete(listener);
      };
    },
  };

  return {
    provider,
    /** What the person does by following the link in the email. */
    verify(email: string) {
      const account = accounts.get(email.toLowerCase());
      if (account) account.user = { ...account.user, emailVerified: true };
    },
    expire() {
      current = null;
      for (const notify of expiry) notify();
    },
    setReachable(value: boolean) {
      reachable = value;
    },
  };
}
