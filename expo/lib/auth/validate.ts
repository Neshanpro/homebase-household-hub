import type { AuthFailure } from "./types";

// What is checked on the phone before anything is sent. The account service checks again: these only save a round trip.

export const NAME_MAX = 40;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const validEmail = (email: string) => {
  const e = email.trim();
  return e.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
};

export type Field = "name" | "email" | "password" | "confirm" | "accepted";
export type Errors = Partial<Record<Field, string>>;

export function emailError(email: string): string | undefined {
  if (!email.trim()) return "Enter your email address.";
  return validEmail(email) ? undefined : "That doesn't look like an email address.";
}

export function signInErrors(v: { email: string; password: string }): Errors {
  const out: Errors = {};
  const email = emailError(v.email);
  if (email) out.email = email;
  if (!v.password) out.password = "Enter your password.";
  return out;
}

export function signUpErrors(v: { name: string; email: string; password: string; confirm: string; accepted: boolean }): Errors {
  const out: Errors = {};
  const name = v.name.trim();
  if (!name) out.name = "Enter the name people at home call you.";
  else if (name.length > NAME_MAX) out.name = `Keep it to ${NAME_MAX} characters.`;
  const email = emailError(v.email);
  if (email) out.email = email;
  if (v.password.length < PASSWORD_MIN) out.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (v.password.length > PASSWORD_MAX) out.password = `Keep it to ${PASSWORD_MAX} characters.`;
  if (!out.password && v.confirm !== v.password) out.confirm = "The two passwords don't match.";
  if (!v.accepted) out.accepted = "Tick this to go on.";
  return out;
}

/** What to tell the person when the account service did not do what was asked. Never a raw error. */
export const FAILURE: Record<AuthFailure, string> = {
  notConfigured: "Accounts aren't available in this version yet. Nothing was sent or saved, and your password wasn't kept.",
  invalid: "That didn't match. Check what you typed and try again.",
  unverified: "Your email address isn't verified yet.",
  expired: "Your session ended. Sign in again.",
  unavailable: "The account service can't be reached right now. Check your connection and try again.",
  error: "Something went wrong and nothing was changed. Try again.",
};
