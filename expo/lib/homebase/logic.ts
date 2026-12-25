import type { Agreement, Commitment, Household, Membership, Role, State, Task, User } from "./types";

/** Points a thank-you gives the person thanked. */
export const THANKS_POINTS = 5;

// ---------- days ----------

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function shiftDay(key: string, by: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + by);
  return dayKey(d);
}

/** Monday of the week `key` is in. */
export function weekStart(key: string): string {
  return shiftDay(key, -((keyToDate(key).getDay() + 6) % 7));
}

// ---------- ids ----------

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export function makeInviteCode(name: string): string {
  const letters = name.replace(/[^a-z]/gi, "").toUpperCase().slice(0, 4).padEnd(4, "X");
  const tail = Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, "0");
  return `${letters}-${tail}`;
}

const normalizeCode = (code: string) => code.replace(/[^a-z0-9]/gi, "").toUpperCase();

// ---------- reading ----------

/** Only what belongs to one household. Every screen reads household data through this. */
export function scoped<T extends { householdId: string }>(list: readonly T[], householdId: string): T[] {
  return list.filter((x) => x.householdId === householdId);
}

export function activeMembership(s: State, userId: string, householdId: string): Membership | undefined {
  return s.memberships.find((m) => m.userId === userId && m.householdId === householdId && !m.leftAt);
}

export function roleOf(s: State, householdId: string, userId: string): Role | undefined {
  return activeMembership(s, userId, householdId)?.role;
}

export function membersOf(s: State, householdId: string): { user: User; membership: Membership }[] {
  return s.memberships
    .filter((m) => m.householdId === householdId && !m.leftAt)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .flatMap((membership) => {
      const user = s.users.find((u) => u.id === membership.userId);
      return user ? [{ user, membership }] : [];
    });
}

export function householdsOf(s: State, userId: string): { household: Household; membership: Membership }[] {
  return s.memberships
    .filter((m) => m.userId === userId && !m.leftAt)
    .flatMap((membership) => {
      const household = s.households.find((h) => h.id === membership.householdId);
      return household ? [{ household, membership }] : [];
    });
}

export function pastHouseholdsOf(s: State, userId: string): { household: Household; membership: Membership }[] {
  return s.memberships
    .filter((m) => m.userId === userId && m.leftAt && !activeMembership(s, userId, m.householdId))
    .sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0))
    .flatMap((membership) => {
      const household = s.households.find((h) => h.id === membership.householdId);
      return household ? [{ household, membership }] : [];
    });
}

/** Points earned and spent in one household. Points never travel between households. */
export function balance(s: State, householdId: string, userId: string): number {
  let total = 0;
  for (const t of scoped(s.tasks, householdId)) if (t.assigneeId === userId && t.doneAt) total += t.points;
  for (const o of scoped(s.offers, householdId)) {
    if (!o.doneAt) continue;
    if (o.takenBy === userId) total += o.points;
    if (o.fromId === userId) total -= o.points;
  }
  for (const t of scoped(s.thanks, householdId)) if (t.toId === userId) total += THANKS_POINTS;
  for (const r of scoped(s.redemptions, householdId)) {
    if (r.userId !== userId) continue;
    total -= s.rewards.find((w) => w.id === r.rewardId)?.cost ?? 0;
  }
  return total;
}

/** Points promised in offers that are still open or in progress. */
export function pledged(s: State, householdId: string, userId: string): number {
  return scoped(s.offers, householdId)
    .filter((o) => o.fromId === userId && !o.doneAt)
    .reduce((sum, o) => sum + o.points, 0);
}

/** What can be spent on a reward or promised in a new offer. */
export function available(s: State, householdId: string, userId: string): number {
  return balance(s, householdId, userId) - pledged(s, householdId, userId);
}

export type TaskState = "done" | "open" | "missed";
export function taskState(t: Task, today: string): TaskState {
  if (t.doneAt) return "done";
  return t.day < today ? "missed" : "open";
}

/** How a member has done on their responsibilities over the last `days` days, today not counted until done. */
export function record(tasks: readonly Task[], userId: string, today: string, days = 28) {
  const from = shiftDay(today, -days);
  let done = 0;
  let missed = 0;
  for (const t of tasks) {
    if (t.assigneeId !== userId || t.day < from || t.day > today) continue;
    const st = taskState(t, today);
    if (st === "done") done += 1;
    else if (st === "missed") missed += 1;
  }
  const total = done + missed;
  return { done, missed, rate: total ? done / total : 1 };
}

/** The household's week so far (Monday to today): what was due and what got done. */
export function weekStanding(tasks: readonly Task[], today: string) {
  const from = weekStart(today);
  const due = tasks.filter((t) => t.day >= from && t.day <= today);
  return { done: due.filter((t) => t.doneAt).length, due: due.length };
}

export type CommitmentState = "kept" | "open" | "overdue";
export function commitmentState(c: Commitment, today: string): CommitmentState {
  if (c.keptAt) return "kept";
  return c.due < today ? "overdue" : "open";
}

export function needsSignature(a: Agreement | undefined, userId: string): boolean {
  if (!a || a.clauses.length === 0) return false;
  return !a.signatures.some((sig) => sig.userId === userId && sig.version === a.version);
}

// ---------- changing ----------
// Each returns a new State, or the same State when the rule refuses the change.

const isAdmin = (s: State, householdId: string, userId: string) => roleOf(s, householdId, userId) === "admin";

export function toggleTask(s: State, id: string, actorId: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.assigneeId !== actorId || !activeMembership(s, actorId, t.householdId)) return s;
  return { ...s, tasks: s.tasks.map((x) => (x.id === id ? { ...x, doneAt: x.doneAt ? undefined : now } : x)) };
}

export function addTask(
  s: State,
  actorId: string,
  task: { householdId: string; title: string; assigneeId: string; day: string; points: number },
): State {
  if (!isAdmin(s, task.householdId, actorId) || !activeMembership(s, task.assigneeId, task.householdId)) return s;
  const title = task.title.trim();
  if (!title) return s;
  return { ...s, tasks: [...s.tasks, { ...task, title, id: uid("t"), symbol: "checklist" }] };
}

export function addOffer(s: State, actorId: string, householdId: string, title: string, points: number, now: number): State {
  if (!activeMembership(s, actorId, householdId)) return s;
  if (!title.trim() || points < 0 || points > available(s, householdId, actorId)) return s;
  return {
    ...s,
    offers: [...s.offers, { id: uid("o"), householdId, fromId: actorId, title: title.trim(), points, createdAt: now }],
  };
}

export function takeOffer(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy || o.fromId === actorId || !activeMembership(s, actorId, o.householdId)) return s;
  return { ...s, offers: s.offers.map((x) => (x.id === id ? { ...x, takenBy: actorId } : x)) };
}

export function releaseOffer(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy !== actorId || o.doneAt) return s;
  return { ...s, offers: s.offers.map((x) => (x.id === id ? { ...x, takenBy: undefined } : x)) };
}

export function completeOffer(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy !== actorId || o.doneAt) return s;
  return { ...s, offers: s.offers.map((x) => (x.id === id ? { ...x, doneAt: now } : x)) };
}

export function withdrawOffer(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.fromId !== actorId || o.takenBy) return s;
  return { ...s, offers: s.offers.filter((x) => x.id !== id) };
}

export function redeem(s: State, rewardId: string, actorId: string, now: number): State {
  const reward = s.rewards.find((r) => r.id === rewardId);
  if (!reward || !activeMembership(s, actorId, reward.householdId)) return s;
  if (reward.cost > available(s, reward.householdId, actorId)) return s;
  return {
    ...s,
    redemptions: [...s.redemptions, { id: uid("x"), householdId: reward.householdId, rewardId, userId: actorId, at: now }],
  };
}

export function addCommitment(s: State, actorId: string, householdId: string, text: string, due: string, now: number): State {
  if (!activeMembership(s, actorId, householdId) || !text.trim()) return s;
  return {
    ...s,
    commitments: [...s.commitments, { id: uid("c"), householdId, userId: actorId, text: text.trim(), due, createdAt: now }],
  };
}

export function setCommitmentKept(s: State, id: string, actorId: string, kept: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId) return s;
  return { ...s, commitments: s.commitments.map((x) => (x.id === id ? { ...x, keptAt: kept ? now : undefined } : x)) };
}

export function addThanks(s: State, fromId: string, toId: string, householdId: string, message: string, now: number): State {
  if (fromId === toId || !message.trim()) return s;
  if (!activeMembership(s, fromId, householdId) || !activeMembership(s, toId, householdId)) return s;
  return { ...s, thanks: [...s.thanks, { id: uid("k"), householdId, fromId, toId, message: message.trim(), at: now }] };
}

export function signAgreement(s: State, householdId: string, userId: string, now: number): State {
  if (!activeMembership(s, userId, householdId)) return s;
  return {
    ...s,
    agreements: s.agreements.map((a) =>
      a.householdId === householdId && needsSignature(a, userId)
        ? { ...a, signatures: [...a.signatures, { userId, version: a.version, at: now }] }
        : a,
    ),
  };
}

/** A changed agreement is a new version, and every member signs again. */
export function addClause(s: State, householdId: string, actorId: string, title: string, body: string, now: number): State {
  if (!isAdmin(s, householdId, actorId) || !title.trim() || !body.trim()) return s;
  const clause = { id: uid("cl"), title: title.trim(), body: body.trim() };
  const existing = s.agreements.find((a) => a.householdId === householdId);
  if (!existing) {
    return { ...s, agreements: [...s.agreements, { householdId, version: 1, updatedAt: now, clauses: [clause], signatures: [] }] };
  }
  return {
    ...s,
    agreements: s.agreements.map((a) =>
      a.householdId === householdId
        ? { ...a, version: a.clauses.length ? a.version + 1 : a.version, updatedAt: now, clauses: [...a.clauses, clause] }
        : a,
    ),
  };
}

export function setRole(s: State, householdId: string, actorId: string, userId: string, role: Role): State {
  if (!isAdmin(s, householdId, actorId)) return s;
  const target = activeMembership(s, userId, householdId);
  if (!target || target.role === role) return s;
  const admins = membersOf(s, householdId).filter((m) => m.membership.role === "admin");
  // A household always keeps at least one admin.
  if (role === "member" && admins.length === 1 && admins[0].user.id === userId) return s;
  return { ...s, memberships: s.memberships.map((m) => (m.id === target.id ? { ...m, role } : m)) };
}

export function removeMember(s: State, householdId: string, actorId: string, userId: string, now: number): State {
  if (!isAdmin(s, householdId, actorId) || actorId === userId) return s;
  const target = activeMembership(s, userId, householdId);
  if (!target) return s;
  return { ...s, memberships: s.memberships.map((m) => (m.id === target.id ? { ...m, leftAt: now } : m)) };
}

/** Leaving ends the membership only: the account, and the household's own history, stay as they were. */
export function leaveHousehold(s: State, householdId: string, userId: string, now: number): State {
  const mine = activeMembership(s, userId, householdId);
  if (!mine) return s;
  let memberships = s.memberships.map((m) => (m.id === mine.id ? { ...m, leftAt: now } : m));
  const remaining = memberships.filter((m) => m.householdId === householdId && !m.leftAt).sort((a, b) => a.joinedAt - b.joinedAt);
  if (remaining.length && !remaining.some((m) => m.role === "admin")) {
    memberships = memberships.map((m) => (m.id === remaining[0].id ? { ...m, role: "admin" as const } : m));
  }
  const next = { ...s, memberships };
  if (userId === s.meId && s.activeHouseholdId === householdId) {
    next.activeHouseholdId = householdsOf(next, userId)[0]?.household.id ?? null;
  }
  return next;
}

export function findHouseholdByCode(s: State, code: string): Household | undefined {
  const wanted = normalizeCode(code);
  return wanted ? s.households.find((h) => normalizeCode(h.inviteCode) === wanted) : undefined;
}

export function joinByCode(s: State, userId: string, code: string, now: number): State {
  const household = findHouseholdByCode(s, code);
  if (!household || activeMembership(s, userId, household.id)) return s;
  return {
    ...s,
    memberships: [...s.memberships, { id: uid("m"), userId, householdId: household.id, role: "member", joinedAt: now }],
    activeHouseholdId: userId === s.meId ? household.id : s.activeHouseholdId,
  };
}

export function createHousehold(s: State, userId: string, name: string, number: string, now: number): State {
  if (!name.trim()) return s;
  const household: Household = {
    id: uid("h"),
    name: name.trim(),
    number: number.trim() || "1",
    inviteCode: makeInviteCode(name),
    createdAt: now,
  };
  return {
    ...s,
    households: [...s.households, household],
    memberships: [...s.memberships, { id: uid("m"), userId, householdId: household.id, role: "admin", joinedAt: now }],
    agreements: [...s.agreements, { householdId: household.id, version: 1, updatedAt: now, clauses: [], signatures: [] }],
    activeHouseholdId: userId === s.meId ? household.id : s.activeHouseholdId,
  };
}

export function switchHousehold(s: State, householdId: string): State {
  return activeMembership(s, s.meId, householdId) ? { ...s, activeHouseholdId: householdId } : s;
}

export function renameHousehold(s: State, householdId: string, actorId: string, name: string, number: string): State {
  if (!isAdmin(s, householdId, actorId) || !name.trim()) return s;
  return {
    ...s,
    households: s.households.map((h) => (h.id === householdId ? { ...h, name: name.trim(), number: number.trim() || h.number } : h)),
  };
}

export function newInviteCode(s: State, householdId: string, actorId: string): State {
  if (!isAdmin(s, householdId, actorId)) return s;
  return { ...s, households: s.households.map((h) => (h.id === householdId ? { ...h, inviteCode: makeInviteCode(h.name) } : h)) };
}

/** Removes one household's example activity. Members, the agreement and the rewards stay. */
export function clearActivity(s: State, householdId: string, actorId: string): State {
  if (!isAdmin(s, householdId, actorId)) return s;
  const keep = <T extends { householdId: string }>(list: T[]) => list.filter((x) => x.householdId !== householdId);
  return {
    ...s,
    tasks: keep(s.tasks),
    offers: keep(s.offers),
    commitments: keep(s.commitments),
    thanks: keep(s.thanks),
    redemptions: keep(s.redemptions),
  };
}
