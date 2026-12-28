import { describe, expect, test } from "bun:test";

import { emptyState } from "../homebase/blank";
import { createMockAuth } from "./mock";
import { notConfigured } from "./notConfigured";
import { createSession } from "./session";
import { FAILURE, signInErrors, signUpErrors, validEmail } from "./validate";

const details = { name: "Sam Okoro", email: "sam@example.test", password: "correct horse" };

describe("the provider this build ships with", () => {
  test("never reports success, never signs anyone in and never returns a user", async () => {
    const session = createSession(notConfigured);
    await session.restore();
    expect(session.get()).toMatchObject({ status: "unauthenticated", user: null });
    expect(await session.signIn(details.email, details.password)).toEqual({ ok: false, reason: "notConfigured" });
    expect(await session.signUp(details)).toEqual({ ok: false, reason: "notConfigured" });
    expect(await session.requestPasswordReset(details.email)).toEqual({ ok: false, reason: "notConfigured" });
    expect(await session.signOut()).toEqual({ ok: false, reason: "notConfigured" });
    expect(session.get()).toEqual({ status: "unauthenticated", user: null, expired: false, pendingEmail: null, problem: null });
    expect(notConfigured.currentUser()).toBeNull();
    expect(session.configured).toBe(false);
  });

  test("nothing is waiting to be verified, so nothing can be resent", async () => {
    const session = createSession(notConfigured);
    await session.signUp(details);
    expect(session.get().pendingEmail).toBeNull();
    expect((await session.resendVerification()).ok).toBe(false);
  });
});

describe("the session, with a stand-in account service", () => {
  test("starts loading, then signed out when there is no session", async () => {
    const session = createSession(createMockAuth().provider);
    expect(session.get().status).toBe("loading");
    await session.restore();
    expect(session.get().status).toBe("unauthenticated");
  });

  test("signing up sends a verification and signs nobody in; signing in works only once verified", async () => {
    const mock = createMockAuth();
    const session = createSession(mock.provider);
    await session.restore();
    expect(await session.signUp({ ...details, name: "  Sam Okoro ", email: " sam@example.test " })).toEqual({ ok: true, value: { email: "sam@example.test", needsVerification: true } });
    expect(session.get()).toMatchObject({ status: "unauthenticated", user: null, pendingEmail: "sam@example.test" });
    expect(await session.signIn(details.email, details.password)).toEqual({ ok: false, reason: "unverified" });
    expect((await session.resendVerification()).ok).toBe(true);
    mock.verify(details.email);
    expect((await session.signIn(details.email, "wrong")).ok).toBe(false);
    expect(session.get().status).toBe("unauthenticated");
    const r = await session.signIn(details.email, details.password);
    expect(r.ok).toBe(true);
    expect(session.get()).toMatchObject({ status: "authenticated", user: { name: "Sam Okoro", email: "sam@example.test" }, pendingEmail: null });
  });

  test("the password is handed to the service and kept nowhere in the session", async () => {
    const mock = createMockAuth();
    const session = createSession(mock.provider);
    await session.signUp(details);
    mock.verify(details.email);
    await session.signIn(details.email, details.password);
    expect(JSON.stringify(session.get())).not.toContain(details.password);
  });

  test("an expired session signs the person out and says why; signing out is plain", async () => {
    const mock = createMockAuth();
    const session = createSession(mock.provider);
    await session.signUp(details);
    mock.verify(details.email);
    await session.signIn(details.email, details.password);
    mock.expire();
    expect(session.get()).toMatchObject({ status: "unauthenticated", user: null, expired: true });
    session.acknowledgeExpired();
    await session.signIn(details.email, details.password);
    expect((await session.signOut()).ok).toBe(true);
    expect(session.get()).toMatchObject({ status: "unauthenticated", user: null, expired: false });
  });

  test("a service that cannot be reached is an error to retry, never a sign-in", async () => {
    const mock = createMockAuth();
    mock.setReachable(false);
    const session = createSession(mock.provider);
    await session.restore();
    expect(session.get()).toMatchObject({ status: "error", problem: "unavailable", user: null });
    expect(await session.signIn(details.email, details.password)).toEqual({ ok: false, reason: "unavailable" });
    mock.setReachable(true);
    await session.restore();
    expect(session.get().status).toBe("unauthenticated");
  });

  test("a new real account starts with no household and no examples", () => {
    const s = emptyState({ id: "acc-1", name: "Sam Okoro", initials: "SO", color: "#9DB2EE", about: "", since: 1 }, "account");
    expect(s.workspace).toBe("account");
    expect([s.households, s.memberships, s.tasks, s.templates, s.offers, s.commitments, s.thanks, s.agreements, s.proposals].every((list) => list.length === 0)).toBe(true);
    expect(s.users.map((u) => u.name)).toEqual(["Sam Okoro"]);
  });
});

describe("what is checked before anything is sent", () => {
  test("email addresses", () => {
    expect(["a@b.co", " sam@example.test "].every(validEmail)).toBe(true);
    expect(["", "sam", "sam@", "sam@example", "sam @example.test", "@example.test"].some(validEmail)).toBe(false);
  });

  test("signing in needs an email address and a password", () => {
    expect(signInErrors({ email: "", password: "" })).toEqual({ email: "Enter your email address.", password: "Enter your password." });
    expect(signInErrors({ email: "sam@example.test", password: "x" })).toEqual({});
  });

  test("signing up needs a name, an email, a long enough password typed twice, and the acknowledgement", () => {
    const good = { ...details, confirm: details.password, accepted: true };
    expect(signUpErrors(good)).toEqual({});
    expect(Object.keys(signUpErrors({ name: " ", email: "x", password: "short", confirm: "", accepted: false })).sort()).toEqual(["accepted", "email", "name", "password"]);
    expect(signUpErrors({ ...good, confirm: "something else" })).toEqual({ confirm: "The two passwords don't match." });
    expect(signUpErrors({ ...good, name: "x".repeat(41) }).name).toBeDefined();
    expect(signUpErrors({ ...good, accepted: false })).toEqual({ accepted: "Tick this to go on." });
  });

  test("every way of failing has a plain message", () => {
    expect(Object.values(FAILURE).every((m) => m.length > 20 && !/error code|undefined|null/i.test(m))).toBe(true);
  });
});
