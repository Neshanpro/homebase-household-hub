// The account layer the app talks to. Nothing here knows which service is behind it: a backend is connected by
// writing one object that fits `AuthProvider` and handing it to `createSession`. Until then the app ships the
// "not configured" provider, which never reports success, never keeps a password and never makes up an account.

/** The signed-in person as the account service knows them. The email stays here: it is never shown to other members. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

/**
 * Why something did not happen.
 * - notConfigured: no account service is connected in this build.
 * - invalid: the service refused what was typed (wrong email or password, email already in use).
 * - unverified: the email address has not been verified yet.
 * - expired: the session ended and the person must sign in again.
 * - unavailable: the service could not be reached.
 * - error: anything else.
 */
export type AuthFailure = "notConfigured" | "invalid" | "unverified" | "expired" | "unavailable" | "error";
export type AuthResult<T = undefined> = { ok: true; value: T } | { ok: false; reason: AuthFailure };

export interface SignUpDetails {
  name: string;
  email: string;
  password: string;
}

export interface AuthProvider {
  /** False for the provider shipped before a backend exists. */
  readonly configured: boolean;
  /** The session kept from last time, or null when there is none. */
  restoreSession(): Promise<AuthResult<AuthUser | null>>;
  signIn(email: string, password: string): Promise<AuthResult<AuthUser>>;
  /** Creates the account. `needsVerification` says whether a verification email was sent. */
  signUp(details: SignUpDetails): Promise<AuthResult<{ email: string; needsVerification: boolean }>>;
  signOut(): Promise<AuthResult>;
  requestPasswordReset(email: string): Promise<AuthResult>;
  resendVerification(email: string): Promise<AuthResult>;
  currentUser(): AuthUser | null;
  /** Called by the provider when the service says the session has ended. Returns a way to stop listening. */
  onSessionExpired(listener: () => void): () => void;
}

/** Where the account stands. "demo" is added by the app when the person is looking at the demo. */
export type AuthStatus = "loading" | "unauthenticated" | "authenticated" | "error";
export type AppAuthStatus = AuthStatus | "demo";
