import type { Agreement, Availability, Commitment, Household, Membership, Offer, OfferTerms, Proposal, Repeat, Role, State, Task, Template, User } from "./types";

// HOMEBASE keeps records, never scores: nothing here ranks members, tallies a balance or penalises anyone.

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

/** Whole days from `a` to `b`. */
export function daysBetween(a: string, b: string): number {
  return Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / 86_400_000);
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

/** The level in force today: a temporary adjustment while it lasts, otherwise the usual one. Never a score. */
export function availabilityOf(m: Membership | undefined, today: string): { level?: Availability; temporary: boolean; until?: string } {
  if (m?.adjustment && m.adjustment.until >= today) return { level: m.adjustment.level, temporary: true, until: m.adjustment.until };
  return { level: m?.availability, temporary: false };
}

export type OfferState = "open" | "accepted" | "rewardDue" | "delivered" | "settled" | "renegotiating" | "disputed";
/**
 * Where an offer stands. Accepted, its task and reward are agreed terms: the task for one person, the reward for
 * the other. With a reward it is settled once the person who did the task confirms they received it.
 */
export function offerState(o: Offer): OfferState {
  if (!o.takenBy) return "open";
  if (o.disputedAt && !(o.resolvedAt && o.resolvedAt >= o.disputedAt)) return "disputed";
  if (o.renegotiation) return "renegotiating";
  if (!o.doneAt) return "accepted";
  if (!o.reward) return "settled";
  if (!o.deliveredAt) return "rewardDue";
  return o.receivedAt ? "settled" : "delivered";
}

/** A member's fulfilled responsibilities, newest first: their contribution record in one household's tasks. */
export function contributionsOf(tasks: readonly Task[], userId: string): Task[] {
  return tasks.filter((t) => t.assigneeId === userId && t.doneAt).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
}

export type TaskState = "suggested" | "declined" | "done" | "open" | "notDone";
export function taskState(t: Task, today: string): TaskState {
  if (t.status === "proposed") return "suggested";
  if (t.status === "declined") return "declined";
  if (t.doneAt) return "done";
  return t.day < today ? "notDone" : "open";
}

export type CommitmentState = "open" | "kept" | "overdue" | "renegotiation" | "renegotiated" | "missed" | "disputed";
/** A factual record of where a promise stands. Nothing is counted against anyone. */
export function commitmentState(c: Commitment, today: string): CommitmentState {
  if (c.disputedAt) return "disputed";
  if (c.missedAt) return "missed";
  if (c.keptAt) return "kept";
  if (c.renegotiation) return "renegotiation";
  if (c.due < today) return "overdue";
  return c.renegotiatedAt ? "renegotiated" : "open";
}

export function needsSignature(a: Agreement | undefined, userId: string): boolean {
  if (!a || a.clauses.length === 0) return false;
  return !a.signatures.some((sig) => sig.userId === userId && sig.version === a.version);
}

/** Something that is waiting for one member's answer. A list of things to do, never a count held against anyone. */
export type Waiting =
  | { kind: "task"; key: string; task: Task }
  | { kind: "handover"; key: string; task: Task }
  | { kind: "template"; key: string; template: Template }
  | { kind: "proposal"; key: string; proposal: Proposal }
  | { kind: "sign"; key: string; agreement: Agreement }
  | { kind: "terms" | "reward" | "receipt" | "dispute"; key: string; offer: Offer }
  | { kind: "newday"; key: string; commitment: Commitment };

export function waitingOn(s: State, householdId: string, userId: string): Waiting[] {
  if (!activeMembership(s, userId, householdId)) return [];
  const out: Waiting[] = [];
  for (const task of scoped(s.tasks, householdId)) {
    if (task.status === "proposed" && task.assigneeId === userId) out.push({ kind: "task", key: `task-${task.id}`, task });
    if (task.handover?.toId === userId && !task.doneAt) out.push({ kind: "handover", key: `handover-${task.id}`, task });
  }
  for (const template of scoped(s.templates, householdId)) {
    if (template.status === "proposed" && template.assigneeId === userId) out.push({ kind: "template", key: `template-${template.id}`, template });
  }
  for (const offer of scoped(s.offers, householdId)) {
    if (offer.fromId !== userId && offer.takenBy !== userId) continue;
    const st = offerState(offer);
    if (st === "renegotiating" && offer.renegotiation?.byId !== userId) out.push({ kind: "terms", key: `terms-${offer.id}`, offer });
    if (st === "rewardDue" && offer.fromId === userId) out.push({ kind: "reward", key: `reward-${offer.id}`, offer });
    if (st === "delivered" && offer.takenBy === userId) out.push({ kind: "receipt", key: `receipt-${offer.id}`, offer });
    if (st === "disputed" && !offer.resolvedBy?.includes(userId)) out.push({ kind: "dispute", key: `dispute-${offer.id}`, offer });
  }
  for (const proposal of scoped(s.proposals, householdId)) {
    if (proposal.status === "open" && proposal.fromId !== userId && !proposal.votes.some((v) => v.userId === userId)) out.push({ kind: "proposal", key: `proposal-${proposal.id}`, proposal });
  }
  const agreement = s.agreements.find((a) => a.householdId === householdId);
  if (agreement && needsSignature(agreement, userId)) out.push({ kind: "sign", key: "sign", agreement });
  for (const commitment of scoped(s.commitments, householdId)) {
    if (commitment.renegotiation && commitment.userId !== userId) out.push({ kind: "newday", key: `newday-${commitment.id}`, commitment });
  }
  return out;
}

// ---------- repeating ----------

export function validRepeat(r: Repeat): boolean {
  if (r.kind === "weekdays") return r.weekdays.length > 0 && r.weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (r.kind === "interval") return Number.isInteger(r.every) && r.every >= 1 && r.every <= 52;
  return true;
}

/** Whether a repeating responsibility falls on `day`. */
export function occursOn(t: Pick<Template, "repeat" | "startDay" | "endDay">, day: string): boolean {
  if (day < t.startDay || (t.endDay && day > t.endDay)) return false;
  const r = t.repeat;
  if (r.kind === "daily") return true;
  if (r.kind === "weekly") return keyToDate(day).getDay() === keyToDate(t.startDay).getDay();
  if (r.kind === "weekdays") return r.weekdays.includes(keyToDate(day).getDay());
  return daysBetween(t.startDay, day) % (r.every * (r.unit === "week" ? 7 : 1)) === 0;
}

/** How far ahead of today dated tasks exist. */
export const HORIZON = 13;

/**
 * Makes the dated tasks agreed repeating responsibilities are due, up to HORIZON days ahead. A task's id is its
 * template and day, and each template remembers how far it has been made, so running this again (the app
 * reopened, a new day) adds only what is new and never a duplicate. Returns the same State when nothing is due.
 */
export function materialise(s: State, today: string): State {
  const until = shiftDay(today, HORIZON);
  const have = new Set(s.tasks.map((t) => t.id));
  const added: Task[] = [];
  let touched = false;
  const templates = s.templates.map((tpl) => {
    if (tpl.status !== "agreed") return tpl;
    const last = tpl.endDay && tpl.endDay < until ? tpl.endDay : until;
    let day = tpl.through ? shiftDay(tpl.through, 1) : tpl.startDay;
    if (day > last) return tpl;
    for (; day <= last; day = shiftDay(day, 1)) {
      if (!occursOn(tpl, day)) continue;
      const id = `t-${tpl.id}-${day}`;
      if (have.has(id)) continue;
      have.add(id);
      added.push({ id, householdId: tpl.householdId, title: tpl.title, symbol: tpl.symbol, assigneeId: tpl.assigneeId, day, status: "agreed", proposedBy: tpl.proposedBy, templateId: tpl.id });
    }
    touched = true;
    return { ...tpl, through: last };
  });
  return touched ? { ...s, templates, tasks: added.length ? [...s.tasks, ...added] : s.tasks } : s;
}

// ---------- changing ----------
// Each returns a new State, or the same State when the rule refuses the change.
// Admins manage membership and household settings only. Everyday records belong to the members they concern:
// no rule below lets an admin change someone else's task, an accepted offer, a promise or the agreement.

const isAdmin = (s: State, householdId: string, userId: string) => roleOf(s, householdId, userId) === "admin";
const isMember = (s: State, householdId: string, userId: string) => Boolean(activeMembership(s, userId, householdId));
const swap = <T extends { id: string }>(list: T[], id: string, next: T): T[] => list.map((x) => (x.id === id ? next : x));

// ----- responsibilities -----

export function toggleTask(s: State, id: string, actorId: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, doneAt: t.doneAt ? undefined : now, appreciatedBy: t.doneAt ? undefined : t.appreciatedBy, handover: undefined }) };
}

/** Another member acknowledges a finished contribution. You cannot appreciate your own. */
export function toggleAppreciation(s: State, id: string, actorId: string): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || !t.doneAt || t.assigneeId === actorId || !isMember(s, t.householdId, actorId)) return s;
  const had = t.appreciatedBy?.includes(actorId);
  const appreciatedBy = had ? (t.appreciatedBy ?? []).filter((x) => x !== actorId) : [...(t.appreciatedBy ?? []), actorId];
  return { ...s, tasks: swap(s.tasks, id, { ...t, appreciatedBy }) };
}

/**
 * Any member can add a responsibility. For yourself it is agreed at once; for someone else it is a suggestion
 * that is theirs only when they accept.
 */
export function addTask(s: State, actorId: string, task: { householdId: string; title: string; assigneeId: string; day: string }): State {
  if (!isMember(s, task.householdId, actorId) || !isMember(s, task.householdId, task.assigneeId)) return s;
  const title = task.title.trim();
  if (!title) return s;
  const status = task.assigneeId === actorId ? "agreed" : "proposed";
  return { ...s, tasks: [...s.tasks, { ...task, title, id: uid("t"), symbol: "checklist", status, proposedBy: actorId }] };
}

/** Only the person a responsibility was suggested to can accept or decline it. */
export function answerTask(s: State, id: string, actorId: string, accept: boolean): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "proposed" || t.assigneeId !== actorId || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, status: accept ? "agreed" : "declined" }) };
}

/** Any member can pick up a responsibility that was declined. */
export function claimTask(s: State, id: string, actorId: string): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "declined" || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, status: "agreed", assigneeId: actorId }) };
}

/** Take back a suggestion that was not accepted, or remove a one-off you set yourself and have not done. */
export function withdrawTask(s: State, id: string, actorId: string): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.proposedBy !== actorId || t.templateId || t.doneAt) return s;
  if (t.status === "agreed" && t.assigneeId !== actorId) return s;
  return { ...s, tasks: s.tasks.filter((x) => x.id !== id) };
}

/** Move your own unfinished responsibility to another day. */
export function moveTask(s: State, id: string, actorId: string, day: string): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || t.doneAt || t.day === day || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, day }) };
}

/** Ask another member to take over your responsibility. It stays yours until they accept. */
export function requestHandover(s: State, id: string, actorId: string, toId: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || t.doneAt || toId === actorId) return s;
  if (!isMember(s, t.householdId, actorId) || !isMember(s, t.householdId, toId)) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, handover: { toId, at: now } }) };
}

export function answerHandover(s: State, id: string, actorId: string, accept: boolean): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.handover?.toId !== actorId || t.doneAt || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: swap(s.tasks, id, accept ? { ...t, assigneeId: actorId, handover: undefined } : { ...t, handover: undefined }) };
}

export function cancelHandover(s: State, id: string, actorId: string): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || !t.handover || t.assigneeId !== actorId) return s;
  return { ...s, tasks: swap(s.tasks, id, { ...t, handover: undefined }) };
}

/**
 * Any member can propose a repeating responsibility. For yourself it starts at once; for someone else it is a
 * proposal, and no task is made from it until they agree.
 */
export function addTemplate(
  s: State,
  actorId: string,
  t: { householdId: string; title: string; assigneeId: string; repeat: Repeat; startDay: string },
  now: number,
): State {
  if (!isMember(s, t.householdId, actorId) || !isMember(s, t.householdId, t.assigneeId)) return s;
  const title = t.title.trim();
  if (!title || !validRepeat(t.repeat)) return s;
  const own = t.assigneeId === actorId;
  const template: Template = { ...t, title, id: uid("r"), symbol: "arrow.triangle.2.circlepath", proposedBy: actorId, status: own ? "agreed" : "proposed", createdAt: now };
  const next = { ...s, templates: [...s.templates, template] };
  return own ? materialise(next, dayKey(now)) : next;
}

export function answerTemplate(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const t = s.templates.find((x) => x.id === id);
  if (!t || t.status !== "proposed" || t.assigneeId !== actorId || !isMember(s, t.householdId, actorId)) return s;
  if (!accept) return { ...s, templates: swap(s.templates, id, { ...t, status: "declined" }) };
  const today = dayKey(now);
  // Agreed late, it starts from today: nothing is made for days that passed while it was only a proposal.
  const agreed: Template = { ...t, status: "agreed", through: t.startDay < today ? shiftDay(today, -1) : undefined };
  return materialise({ ...s, templates: swap(s.templates, id, agreed) }, today);
}

/**
 * The person who carries a repeating responsibility can stop it; whoever proposed one that was not agreed can
 * take it back. What was already done stays in the history.
 */
export function endTemplate(s: State, id: string, actorId: string, now: number): State {
  const t = s.templates.find((x) => x.id === id);
  if (!t || !isMember(s, t.householdId, actorId)) return s;
  if (t.status === "proposed" || t.status === "declined") {
    return t.proposedBy === actorId ? { ...s, templates: s.templates.filter((x) => x.id !== id) } : s;
  }
  if (t.status !== "agreed" || t.assigneeId !== actorId) return s;
  const today = dayKey(now);
  return {
    ...s,
    templates: swap(s.templates, id, { ...t, status: "ended", endDay: today }),
    tasks: s.tasks.filter((x) => !(x.templateId === id && !x.doneAt && x.day > today)),
  };
}

// ----- availability -----

/** A member sets their own usual availability; `undefined` clears it. No one sets it for anyone else. */
export function setAvailability(s: State, householdId: string, actorId: string, level: Availability | undefined): State {
  const m = activeMembership(s, actorId, householdId);
  if (!m || m.availability === level) return s;
  return { ...s, memberships: swap(s.memberships, m.id, { ...m, availability: level }) };
}

/** A temporary change to your own availability, until a day; `null` ends it early. */
export function setAdjustment(s: State, householdId: string, actorId: string, adjustment: { level: Availability; until: string } | null, today: string): State {
  const m = activeMembership(s, actorId, householdId);
  if (!m) return s;
  if (!adjustment) return m.adjustment ? { ...s, memberships: swap(s.memberships, m.id, { ...m, adjustment: undefined }) } : s;
  if (adjustment.until < today) return s;
  return { ...s, memberships: swap(s.memberships, m.id, { ...m, adjustment: { level: adjustment.level, until: adjustment.until } }) };
}

// ----- offers -----

const cleanTerms = (t: OfferTerms): OfferTerms => ({
  title: t.title.trim(),
  description: t.description?.trim() || undefined,
  reward: t.reward?.trim() || undefined,
  deadline: t.deadline || undefined,
});
const sameTerms = (a: OfferTerms, b: OfferTerms) => a.title === b.title && a.description === b.description && a.reward === b.reward && a.deadline === b.deadline;
const partyTo = (o: Offer, userId: string) => o.fromId === userId || o.takenBy === userId;

/** Any member can ask for a specific task and say what, if anything, they give in return. */
export function addOffer(s: State, actorId: string, householdId: string, terms: OfferTerms, now: number): State {
  const t = cleanTerms(terms);
  if (!isMember(s, householdId, actorId) || !t.title) return s;
  return { ...s, offers: [...s.offers, { id: uid("o"), householdId, fromId: actorId, ...t, createdAt: now }] };
}

/** Accepting makes the task and the reward agreed terms between the two people. */
export function takeOffer(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy || o.fromId === actorId || !isMember(s, o.householdId, actorId)) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, takenBy: actorId, takenAt: now }) };
}

export function withdrawOffer(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.fromId !== actorId || o.takenBy) return s;
  return { ...s, offers: s.offers.filter((x) => x.id !== id) };
}

export function completeOffer(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy !== actorId || offerState(o) !== "accepted") return s;
  return { ...s, offers: swap(s.offers, id, { ...o, doneAt: now }) };
}

/** Only the person who offered the reward can say it was delivered, and only after the task is done. */
export function confirmDelivered(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.fromId !== actorId || offerState(o) !== "rewardDue") return s;
  return { ...s, offers: swap(s.offers, id, { ...o, deliveredAt: now }) };
}

/** The person who did the task says whether they got the reward. "Not received" is a disagreement to sort out. */
export function answerReceipt(s: State, id: string, actorId: string, received: boolean, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.takenBy !== actorId || offerState(o) !== "delivered") return s;
  return { ...s, offers: swap(s.offers, id, received ? { ...o, receivedAt: now } : { ...o, receiptRefusedAt: now, disputedAt: now, resolvedBy: undefined }) };
}

/**
 * Either party can ask to change the agreed terms, or (before the task is done) to call the agreement off.
 * Nothing changes until the other party agrees.
 */
export function requestRenegotiation(s: State, id: string, actorId: string, change: OfferTerms | "release", now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || !partyTo(o, actorId)) return s;
  const st = offerState(o);
  if (st !== "accepted" && st !== "rewardDue") return s;
  if (change === "release") {
    if (st !== "accepted") return s;
    return { ...s, offers: swap(s.offers, id, { ...o, renegotiation: { ...cleanTerms(o), byId: actorId, at: now, release: true } }) };
  }
  const t = cleanTerms(change);
  // Once the task is done, only what is given in return can still change.
  const terms = st === "rewardDue" ? { ...cleanTerms(o), reward: t.reward } : t;
  if (!terms.title || sameTerms(terms, cleanTerms(o))) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, renegotiation: { ...terms, byId: actorId, at: now } }) };
}

/** The other party agrees, and the new terms apply, or does not, and the offer is marked as a disagreement. */
export function answerRenegotiation(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  const r = o?.renegotiation;
  if (!o || !r || offerState(o) !== "renegotiating" || !partyTo(o, actorId) || r.byId === actorId) return s;
  if (!accept) return { ...s, offers: swap(s.offers, id, { ...o, renegotiation: undefined, disputedAt: now, resolvedBy: undefined }) };
  if (r.release) return { ...s, offers: swap(s.offers, id, { ...o, renegotiation: undefined, takenBy: undefined, takenAt: undefined }) };
  return {
    ...s,
    offers: swap(s.offers, id, { ...o, title: r.title, description: r.description, reward: r.reward, deadline: r.deadline, renegotiation: undefined, renegotiatedAt: now }),
  };
}

export function cancelRenegotiation(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.renegotiation?.byId !== actorId) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, renegotiation: undefined }) };
}

/** A disagreement ends only when both parties say it is sorted. */
export function resolveDispute(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || offerState(o) !== "disputed" || !partyTo(o, actorId) || o.resolvedBy?.includes(actorId)) return s;
  const resolvedBy = [...(o.resolvedBy ?? []), actorId];
  if (resolvedBy.length < 2) return { ...s, offers: swap(s.offers, id, { ...o, resolvedBy }) };
  const settledReward = o.deliveredAt && !o.receivedAt ? now : o.receivedAt;
  return { ...s, offers: swap(s.offers, id, { ...o, resolvedBy: undefined, resolvedAt: now, receivedAt: settledReward }) };
}

// ----- promises -----

export function addCommitment(s: State, actorId: string, householdId: string, text: string, due: string, now: number): State {
  if (!isMember(s, householdId, actorId) || !text.trim()) return s;
  return { ...s, commitments: [...s.commitments, { id: uid("c"), householdId, userId: actorId, text: text.trim(), due, createdAt: now }] };
}

export function setCommitmentKept(s: State, id: string, actorId: string, kept: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.disputedAt || Boolean(c.keptAt) === kept) return s;
  return { ...s, commitments: swap(s.commitments, id, kept ? { ...c, keptAt: now, missedAt: undefined, renegotiation: undefined } : { ...c, keptAt: undefined }) };
}

/** The owner records that a promise did not happen. A fact on the record, nothing more. */
export function setCommitmentMissed(s: State, id: string, actorId: string, missed: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.keptAt || c.disputedAt || Boolean(c.missedAt) === missed) return s;
  return { ...s, commitments: swap(s.commitments, id, missed ? { ...c, missedAt: now, renegotiation: undefined } : { ...c, missedAt: undefined }) };
}

/** The owner asks for a new day. Another member agrees before it changes (in a home of one it changes at once). */
export function requestCommitmentChange(s: State, id: string, actorId: string, due: string, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.keptAt || c.missedAt || c.disputedAt || due === c.due || !isMember(s, c.householdId, actorId)) return s;
  if (membersOf(s, c.householdId).length < 2) {
    return { ...s, commitments: swap(s.commitments, id, { ...c, due, originalDue: c.originalDue ?? c.due, renegotiatedAt: now, renegotiation: undefined }) };
  }
  return { ...s, commitments: swap(s.commitments, id, { ...c, renegotiation: { due, at: now } }) };
}

export function answerCommitmentChange(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.renegotiation || c.userId === actorId || !isMember(s, c.householdId, actorId)) return s;
  const next: Commitment = accept
    ? { ...c, due: c.renegotiation.due, originalDue: c.originalDue ?? c.due, renegotiatedAt: now, renegotiation: undefined }
    : { ...c, renegotiation: undefined, disputedAt: now, disputedBy: actorId };
  return { ...s, commitments: swap(s.commitments, id, next) };
}

export function cancelCommitmentChange(s: State, id: string, actorId: string): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.renegotiation || c.userId !== actorId) return s;
  return { ...s, commitments: swap(s.commitments, id, { ...c, renegotiation: undefined }) };
}

/** Another member does not agree that a promise was kept. */
export function disputeCommitment(s: State, id: string, actorId: string, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.keptAt || c.disputedAt || c.userId === actorId || !isMember(s, c.householdId, actorId)) return s;
  return { ...s, commitments: swap(s.commitments, id, { ...c, disputedAt: now, disputedBy: actorId }) };
}

/** The member who disagreed says it is sorted. */
export function settleCommitmentDispute(s: State, id: string, actorId: string): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.disputedAt || c.disputedBy !== actorId) return s;
  return { ...s, commitments: swap(s.commitments, id, { ...c, disputedAt: undefined, disputedBy: undefined }) };
}

// ----- recognition -----

export function addThanks(s: State, fromId: string, toId: string, householdId: string, message: string, now: number): State {
  if (fromId === toId || !message.trim()) return s;
  if (!isMember(s, householdId, fromId) || !isMember(s, householdId, toId)) return s;
  return { ...s, thanks: [...s.thanks, { id: uid("k"), householdId, fromId, toId, message: message.trim(), at: now }] };
}

// ----- agreement -----

/** A member who has not yet approved the current version (someone who joined later, say) adds their approval. */
export function signAgreement(s: State, householdId: string, userId: string, now: number): State {
  if (!isMember(s, householdId, userId)) return s;
  const a = s.agreements.find((x) => x.householdId === householdId);
  if (!a || !needsSignature(a, userId)) return s;
  return { ...s, agreements: s.agreements.map((x) => (x === a ? { ...a, signatures: [...a.signatures, { userId, version: a.version, at: now }] } : x)) };
}

/** Adopts an open proposal once every other member of the household has approved it. */
function settleProposal(s: State, id: string, now: number): State {
  const p = s.proposals.find((x) => x.id === id);
  if (!p || p.status !== "open") return s;
  const others = membersOf(s, p.householdId).filter((m) => m.user.id !== p.fromId);
  if (!others.every((m) => p.votes.some((v) => v.userId === m.user.id && v.approve))) return s;
  const a: Agreement = s.agreements.find((x) => x.householdId === p.householdId) ?? { householdId: p.householdId, version: 1, updatedAt: now, clauses: [], signatures: [], history: [] };
  const clauses = p.clauseId
    ? a.clauses.map((c) => (c.id === p.clauseId ? { ...c, title: p.title, body: p.body } : c))
    : [...a.clauses, { id: uid("cl"), title: p.title, body: p.body }];
  const first = a.clauses.length === 0 && a.history.length === 0;
  const version = first ? a.version : a.version + 1;
  // The version being replaced is kept exactly as it was.
  const history = first ? a.history : [...a.history, { version: a.version, clauses: a.clauses, adoptedAt: a.updatedAt, proposalId: a.proposalId }];
  const approvals = [{ userId: p.fromId, version, at: p.createdAt }, ...others.map((m) => ({ userId: m.user.id, version, at: p.votes.find((v) => v.userId === m.user.id)?.at ?? now }))];
  const next: Agreement = { ...a, version, updatedAt: now, clauses, proposalId: p.id, history, signatures: [...a.signatures, ...approvals] };
  return {
    ...s,
    agreements: s.agreements.some((x) => x.householdId === p.householdId) ? s.agreements.map((x) => (x.householdId === p.householdId ? next : x)) : [...s.agreements, next],
    proposals: swap(s.proposals, id, { ...p, status: "approved", closedAt: now, resultVersion: version }),
  };
}

/**
 * Any member can propose a new clause, or a change to one (`clauseId`). Nothing in the agreement changes until
 * every other member approves; then it becomes a new version. Admins have no shortcut.
 */
export function proposeClause(s: State, householdId: string, actorId: string, clause: { clauseId?: string; title: string; body: string }, now: number): State {
  const title = clause.title.trim();
  const body = clause.body.trim();
  if (!isMember(s, householdId, actorId) || !title || !body) return s;
  if (clause.clauseId) {
    const current = s.agreements.find((a) => a.householdId === householdId)?.clauses.find((c) => c.id === clause.clauseId);
    if (!current || (current.title === title && current.body === body)) return s;
  }
  const p: Proposal = { id: uid("p"), householdId, fromId: actorId, clauseId: clause.clauseId, title, body, createdAt: now, votes: [], status: "open" };
  return settleProposal({ ...s, proposals: [...s.proposals, p] }, p.id, now);
}

/** Each other member answers once. One rejection closes the proposal; the proposer can put forward a revised one. */
export function voteProposal(s: State, id: string, actorId: string, approve: boolean, now: number): State {
  const p = s.proposals.find((x) => x.id === id);
  if (!p || p.status !== "open" || p.fromId === actorId || !isMember(s, p.householdId, actorId)) return s;
  if (p.votes.some((v) => v.userId === actorId)) return s;
  const voted: Proposal = { ...p, votes: [...p.votes, { userId: actorId, approve, at: now }] };
  if (!approve) return { ...s, proposals: swap(s.proposals, id, { ...voted, status: "rejected", closedAt: now }) };
  return settleProposal({ ...s, proposals: swap(s.proposals, id, voted) }, id, now);
}

export function withdrawProposal(s: State, id: string, actorId: string, now: number): State {
  const p = s.proposals.find((x) => x.id === id);
  if (!p || p.status !== "open" || p.fromId !== actorId) return s;
  return { ...s, proposals: swap(s.proposals, id, { ...p, status: "withdrawn", closedAt: now }) };
}

// ----- membership and settings (admins) -----

/** Tidies what was waiting on someone who is no longer in the household. Finished records are left as they are. */
function afterDeparture(s: State, householdId: string, userId: string, now: number): State {
  const today = dayKey(now);
  let next: State = {
    ...s,
    templates: s.templates
      .filter((t) => !(t.householdId === householdId && t.assigneeId === userId && t.status === "proposed"))
      .map((t) => (t.householdId === householdId && t.assigneeId === userId && t.status === "agreed" ? { ...t, status: "ended" as const, endDay: today } : t)),
    tasks: s.tasks
      .filter((t) => !(t.householdId === householdId && t.assigneeId === userId && !t.doneAt && t.day >= today))
      .map((t) => (t.householdId === householdId && t.handover?.toId === userId ? { ...t, handover: undefined } : t)),
    proposals: s.proposals.map((p) => (p.householdId === householdId && p.status === "open" && p.fromId === userId ? { ...p, status: "withdrawn" as const, closedAt: now } : p)),
  };
  for (const p of next.proposals.filter((x) => x.householdId === householdId && x.status === "open")) next = settleProposal(next, p.id, now);
  return next;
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
  return afterDeparture({ ...s, memberships: s.memberships.map((m) => (m.id === target.id ? { ...m, leftAt: now } : m)) }, householdId, userId, now);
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
  const next = afterDeparture({ ...s, memberships }, householdId, userId, now);
  if (userId === s.meId && s.activeHouseholdId === householdId) {
    return { ...next, activeHouseholdId: householdsOf(next, userId)[0]?.household.id ?? null };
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
    agreements: [...s.agreements, { householdId: household.id, version: 1, updatedAt: now, clauses: [], signatures: [], history: [] }],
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
