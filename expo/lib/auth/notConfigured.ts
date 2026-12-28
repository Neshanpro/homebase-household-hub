import type { AuthProvider, AuthResult } from "./types";

const no = <T>(): Promise<AuthResult<T>> => Promise.resolve({ ok: false, reason: "notConfigured" });

/**
 * The provider this build ships with: no account service is connected. Every request is answered "not
 * configured". It reports no success, keeps nothing it is given (a password least of all) and never returns a user.
 */
export const notConfigured: AuthProvider = {
  configured: false,
  // Truthfully: there is no session, because there is nowhere for one to come from.
  restoreSession: () => Promise.resolve({ ok: true, value: null }),
  signIn: () => no(),
  signUp: () => no(),
  signOut: () => no(),
  requestPasswordReset: () => no(),
  resendVerification: () => no(),
  currentUser: () => null,
  onSessionExpired: () => () => {},
};
