import type { Agreement, Availability, Commitment, CommitmentEvent, Household, Membership, Offer, OfferDispute, OfferMark, OfferNegotiation, OfferOutcome, OfferTerms, Proposal, Repeat, Role, State, Task, TaskChange, Template, User } from "./types";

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

export type OfferState = "closed" | "open" | "accepted" | "rewardDue" | "delivered" | "settled" | "renegotiating" | "disputed";
/** The request to change agreed terms that is still waiting for the other party, if any. */
export function pendingNegotiation(o: Offer): OfferNegotiation | undefined {
  return o.negotiations.find((n) => !n.decision);
}

/** The disagreement both parties have not yet said is sorted, if any. */
export function openDispute(o: Offer): OfferDispute | undefined {
  return o.disputes.find((d) => !d.resolvedAt);
}

/** The handover of a task that is still waiting for an answer, if any. Until answered, nothing has changed. */
export function pendingHandover(s: State, taskId: string): TaskChange | undefined {
  return s.taskChanges.find((c) => c.taskId === taskId && c.kind === "handover" && !c.decision);
}

/** Everything asked of a task, oldest first: who asked to hand it over or move it, and how that was answered. */
export function taskTrail(s: State, taskId: string): TaskChange[] {
  return s.taskChanges.filter((c) => c.taskId === taskId).sort((a, b) => a.requestedAt - b.requestedAt);
}

/**
 * Where an offer stands. Accepted, its task and reward are agreed terms: the task for one person, the reward for
 * the other. With a reward it is settled once the person who did the task confirms they received it.
 */
export function offerState(o: Offer): OfferState {
  if (o.closedAt) return "closed";
  if (!o.takenBy) return "open";
  if (openDispute(o)) return "disputed";
  if (pendingNegotiation(o)) return "renegotiating";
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
/**
 * A factual record of where a promise stands. Overdue is worked out from the date and nothing else; missed is
 * only ever a recorded outcome (`missedAt`), never something a passing midnight sets. Nothing is counted
 * against anyone.
 */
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
  | { kind: "handover"; key: string; task: Task; change: TaskChange }
  | { kind: "template"; key: string; template: Template }
  | { kind: "proposal"; key: string; proposal: Proposal }
  | { kind: "sign"; key: string; agreement: Agreement }
  | { kind: "terms" | "reward" | "receipt" | "dispute"; key: string; offer: Offer }
  | { kind: "newday"; key: string; commitment: Commitment }
  /** A disagreement about a promise where the other person has suggested how to settle it. */
  | { kind: "settle"; key: string; commitment: Commitment };

export function waitingOn(s: State, householdId: string, userId: string): Waiting[] {
  if (!activeMembership(s, userId, householdId)) return [];
  const out: Waiting[] = [];
  for (const task of scoped(s.tasks, householdId)) {
    if (task.status === "proposed" && task.assigneeId === userId) out.push({ kind: "task", key: `task-${task.id}`, task });
    const change = pendingHandover(s, task.id);
    if (change?.toAssigneeId === userId && !task.doneAt) out.push({ kind: "handover", key: `handover-${task.id}`, task, change });
  }
  for (const template of scoped(s.templates, householdId)) {
    if (template.status === "proposed" && template.assigneeId === userId) out.push({ kind: "template", key: `template-${template.id}`, template });
  }
  for (const offer of scoped(s.offers, householdId)) {
    if (offer.fromId !== userId && offer.takenBy !== userId) continue;
    const st = offerState(offer);
    if (st === "renegotiating" && pendingNegotiation(offer)?.byId !== userId) out.push({ kind: "terms", key: `terms-${offer.id}`, offer });
    if (st === "rewardDue" && offer.fromId === userId) out.push({ kind: "reward", key: `reward-${offer.id}`, offer });
    if (st === "delivered" && offer.takenBy === userId) out.push({ kind: "receipt", key: `receipt-${offer.id}`, offer });
    const open = openDispute(offer);
    // Waiting on this member while the other party's latest word is not one they have matched.
    const theirs = open ? lastResponse(open, offer.fromId === userId ? offer.takenBy : offer.fromId) : undefined;
    const mine = open ? lastResponse(open, userId) : undefined;
    if (st === "disputed" && open && (!mine || (theirs && theirs.at > mine.at))) out.push({ kind: "dispute", key: `dispute-${offer.id}`, offer });
  }
  for (const proposal of scoped(s.proposals, householdId)) {
    if (proposal.status === "open" && proposal.fromId !== userId && !proposal.votes.some((v) => v.userId === userId)) out.push({ kind: "proposal", key: `proposal-${proposal.id}`, proposal });
  }
  const agreement = s.agreements.find((a) => a.householdId === householdId);
  if (agreement && needsSignature(agreement, userId)) out.push({ kind: "sign", key: "sign", agreement });
  for (const commitment of scoped(s.commitments, householdId)) {
    if (commitment.renegotiation && commitment.userId !== userId) out.push({ kind: "newday", key: `newday-${commitment.id}`, commitment });
    // A disagreement I am part of, where the other person has put an outcome forward: it waits for my answer.
    const involved = commitment.userId === userId || commitment.disputedBy === userId;
    if (commitment.disputedAt && involved && commitment.resolution && commitment.resolution.byId !== userId) out.push({ kind: "settle", key: `settle-${commitment.id}`, commitment });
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

/** How far ahead of today dated tasks are always kept made. */
export const HORIZON = 13;
/** The furthest ahead a week can be looked at and filled in. */
export const FAR = 366;

/**
 * Makes the dated tasks agreed repeating responsibilities are due, up to HORIZON days ahead. It depends only on
 * the State and the day it is given. A task is identified by its template and scheduled day (its id is built from
 * both), and each template remembers how far it has been made, so running this again (the app reopened, a new
 * day, a retry) adds only what is new and never a duplicate, even if a task was since moved to another day.
 * Proposed, declined and ended templates make nothing. Returns the same State when nothing is due.
 * `through` asks for a later day than the usual horizon (someone is looking at a week further ahead); it is never
 * taken past FAR days from today, and asking for an earlier day than is already made changes nothing.
 */
export function materialise(s: State, today: string, through?: string): State {
  const usual = shiftDay(today, HORIZON);
  const far = shiftDay(today, FAR);
  const until = through && through > usual ? (through > far ? far : through) : usual;
  const ids = new Set(s.tasks.map((t) => t.id));
  const made = new Set(s.tasks.filter((t) => t.templateId).map((t) => `${t.templateId}|${t.scheduledDay ?? t.day}`));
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
      const pair = `${tpl.id}|${day}`;
      if (ids.has(id) || made.has(pair)) continue;
      ids.add(id);
      made.add(pair);
      added.push({ id, householdId: tpl.householdId, title: tpl.title, symbol: tpl.symbol, assigneeId: tpl.assigneeId, day, scheduledDay: day, status: "agreed", proposedBy: tpl.proposedBy, templateId: tpl.id });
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
/** Answers a change request. The record is kept; only its decision is filled in, once. */
const decide = (list: TaskChange[], id: string, decision: NonNullable<TaskChange["decision"]>, responderId: string, now: number): TaskChange[] =>
  list.map((c) => (c.id === id && !c.decision ? { ...c, decision, responderId, decidedAt: now } : c));
const event = (c: Commitment, kind: CommitmentEvent["kind"], byId: string, at: number, more: Partial<CommitmentEvent> = {}): CommitmentEvent[] => [...c.events, { at, byId, kind, ...more }];

// ----- responsibilities -----

export function toggleTask(s: State, id: string, actorId: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || !isMember(s, t.householdId, actorId)) return s;
  // Doing it yourself ends a handover you had asked for; the request stays on the record as withdrawn.
  const asked = pendingHandover(s, id);
  return {
    ...s,
    tasks: swap(s.tasks, id, { ...t, doneAt: t.doneAt ? undefined : now, appreciatedBy: t.doneAt ? undefined : t.appreciatedBy }),
    taskChanges: asked && !t.doneAt ? decide(s.taskChanges, asked.id, "withdrawn", actorId, now) : s.taskChanges,
  };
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

/**
 * Move your own unfinished responsibility to another day. The move is recorded (from which day, to which, by
 * whom, when); a finished task cannot be moved, so what was done on a day is never rewritten.
 */
export function moveTask(s: State, id: string, actorId: string, day: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || t.doneAt || t.day === day || !isMember(s, t.householdId, actorId)) return s;
  const change: TaskChange = {
    id: uid("ch"), householdId: t.householdId, taskId: id, kind: "move", requesterId: actorId, fromAssigneeId: t.assigneeId, fromDay: t.day, toAssigneeId: t.assigneeId, toDay: day,
    requestedAt: now, decision: "accepted", responderId: actorId, decidedAt: now,
  };
  return { ...s, tasks: swap(s.tasks, id, { ...t, day }), taskChanges: [...s.taskChanges, change] };
}

/** Ask another member to take over your responsibility. Until they accept it stays yours, and you stay responsible. */
export function requestHandover(s: State, id: string, actorId: string, toId: string, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  if (!t || t.status !== "agreed" || t.assigneeId !== actorId || t.doneAt || toId === actorId || pendingHandover(s, id)) return s;
  if (!isMember(s, t.householdId, actorId) || !isMember(s, t.householdId, toId)) return s;
  const change: TaskChange = { id: uid("ch"), householdId: t.householdId, taskId: id, kind: "handover", requesterId: actorId, fromAssigneeId: t.assigneeId, fromDay: t.day, toAssigneeId: toId, toDay: t.day, requestedAt: now };
  return { ...s, taskChanges: [...s.taskChanges, change] };
}

/** Only the person asked can answer. Accepting is what makes the task theirs; the request and the answer are kept. */
export function answerHandover(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const t = s.tasks.find((x) => x.id === id);
  const c = pendingHandover(s, id);
  if (!t || !c || c.toAssigneeId !== actorId || t.doneAt || !isMember(s, t.householdId, actorId)) return s;
  return { ...s, tasks: accept ? swap(s.tasks, id, { ...t, assigneeId: actorId }) : s.tasks, taskChanges: decide(s.taskChanges, c.id, accept ? "accepted" : "declined", actorId, now) };
}

export function cancelHandover(s: State, id: string, actorId: string, now: number): State {
  const c = pendingHandover(s, id);
  if (!c || c.requesterId !== actorId) return s;
  return { ...s, taskChanges: decide(s.taskChanges, c.id, "withdrawn", actorId, now) };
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
  return { ...s, offers: [...s.offers, { id: uid("o"), householdId, fromId: actorId, ...t, createdAt: now, negotiations: [], disputes: [] }] };
}

/** Accepting makes the task and the reward agreed terms between the two people. */
export function takeOffer(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.closedAt || o.takenBy || o.fromId === actorId || !isMember(s, o.householdId, actorId)) return s;
  // Nobody can agree terms with someone who no longer lives here.
  if (!isMember(s, o.householdId, o.fromId)) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, takenBy: actorId, takenAt: now, acceptedTerms: cleanTerms(o) }) };
}

// ----- a member's own marks on offers -----

export function offerMarked(s: State, offerId: string, userId: string, kind: OfferMark["kind"]): boolean {
  return s.offerMarks.some((m) => m.offerId === offerId && m.userId === userId && m.kind === kind);
}

/** Saves an offer for later, or takes the mark off. It is the member's own note: the offer itself is untouched. */
export function toggleOfferSaved(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || !isMember(s, o.householdId, actorId)) return s;
  if (offerMarked(s, id, actorId, "saved")) return { ...s, offerMarks: s.offerMarks.filter((m) => !(m.offerId === id && m.userId === actorId && m.kind === "saved")) };
  return { ...s, offerMarks: [...s.offerMarks, { offerId: id, userId: actorId, kind: "saved" }] };
}

/** "Not now": puts an open offer aside for this member only. Everyone else still sees it, and it can be shown again. */
export function setOfferHidden(s: State, id: string, actorId: string, hidden: boolean): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || !isMember(s, o.householdId, actorId) || offerMarked(s, id, actorId, "hidden") === hidden) return s;
  if (hidden && (offerState(o) !== "open" || o.fromId === actorId)) return s;
  if (!hidden) return { ...s, offerMarks: s.offerMarks.filter((m) => !(m.offerId === id && m.userId === actorId && m.kind === "hidden")) };
  return { ...s, offerMarks: [...s.offerMarks, { offerId: id, userId: actorId, kind: "hidden" }] };
}

/** Brings back every offer this member put aside in one household. */
export function showHiddenOffers(s: State, householdId: string, actorId: string): State {
  const here = new Set(scoped(s.offers, householdId).map((o) => o.id));
  const offerMarks = s.offerMarks.filter((m) => !(m.userId === actorId && m.kind === "hidden" && here.has(m.offerId)));
  return offerMarks.length === s.offerMarks.length ? s : { ...s, offerMarks };
}

export type OfferBucket = "open" | "active" | "done";
/** Where an offer is listed: still open, agreed and under way, or over (settled, or closed). */
export function offerBucket(o: Offer): OfferBucket {
  const st = offerState(o);
  return st === "open" ? "open" : st === "settled" || st === "closed" ? "done" : "active";
}

/** The open offers a member is shown: everything open in the household except what they put aside. */
export function openOffersFor(s: State, householdId: string, userId: string): Offer[] {
  return scoped(s.offers, householdId).filter((o) => offerBucket(o) === "open" && !offerMarked(s, o.id, userId, "hidden"));
}

/**
 * The list the Offers screen opens on for one household: what is open when there is something to look at, otherwise
 * what the member is part of. Worked out from the household each time, so switching household never leaves a stale one.
 */
export function defaultOfferBucket(s: State, householdId: string, userId: string): OfferBucket {
  if (openOffersFor(s, householdId, userId).length > 0) return "open";
  return scoped(s.offers, householdId).some((o) => offerBucket(o) === "active" && partyTo(o, userId)) ? "active" : "open";
}

/** How many members are at each availability level today. Members who have not said are left out. Never a ranking. */
export function availabilityCounts(s: State, householdId: string, today: string): Record<Availability, number> {
  const out: Record<Availability, number> = { usual: 0, more: 0, limited: 0 };
  for (const { membership } of membersOf(s, householdId)) {
    const level = availabilityOf(membership, today).level;
    if (level) out[level] += 1;
  }
  return out;
}

export function withdrawOffer(s: State, id: string, actorId: string): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || o.fromId !== actorId || o.takenBy || o.closedAt) return s;
  return { ...s, offers: s.offers.filter((x) => x.id !== id), offerMarks: s.offerMarks.filter((m) => m.offerId !== id) };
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
  return { ...s, offers: swap(s.offers, id, received ? { ...o, receivedAt: now } : { ...o, receiptRefusedAt: now, disputes: [...o.disputes, { id: uid("d"), openedBy: actorId, openedAt: now, reason: "notReceived", responses: [] }] }) };
}

/**
 * Either party can ask to change the agreed terms, or (before the task is done) to call the agreement off.
 * The request is added to the offer's record; the terms themselves do not change until the other party agrees.
 */
export function requestRenegotiation(s: State, id: string, actorId: string, change: OfferTerms | "release", now: number): State {
  const o = s.offers.find((x) => x.id === id);
  if (!o || !partyTo(o, actorId)) return s;
  const st = offerState(o);
  if (st !== "accepted" && st !== "rewardDue") return s;
  if (change === "release") {
    if (st !== "accepted") return s;
    return { ...s, offers: swap(s.offers, id, { ...o, negotiations: [...o.negotiations, { id: uid("n"), byId: actorId, at: now, terms: cleanTerms(o), release: true }] }) };
  }
  const t = cleanTerms(change);
  // Once the task is done, only what is given in return can still change.
  const terms = st === "rewardDue" ? { ...cleanTerms(o), reward: t.reward } : t;
  if (!terms.title || sameTerms(terms, cleanTerms(o))) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, negotiations: [...o.negotiations, { id: uid("n"), byId: actorId, at: now, terms }] }) };
}

/**
 * The other party agrees, and the new terms apply, or does not, and a disagreement is opened with the terms left
 * as they were. Either way the request stays on the record with who answered, how and when.
 */
export function answerRenegotiation(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  const r = o ? pendingNegotiation(o) : undefined;
  if (!o || !r || offerState(o) !== "renegotiating" || !partyTo(o, actorId) || r.byId === actorId) return s;
  const negotiations = o.negotiations.map((n) => (n.id === r.id ? { ...n, decision: accept ? ("accepted" as const) : ("declined" as const), responderId: actorId, decidedAt: now } : n));
  if (!accept) {
    return { ...s, offers: swap(s.offers, id, { ...o, negotiations, disputes: [...o.disputes, { id: uid("d"), openedBy: actorId, openedAt: now, reason: "changeRefused", negotiationId: r.id, responses: [] }] }) };
  }
  if (r.release) return { ...s, offers: swap(s.offers, id, { ...o, negotiations, takenBy: undefined, takenAt: undefined, acceptedTerms: undefined }) };
  return { ...s, offers: swap(s.offers, id, { ...o, ...r.terms, negotiations, renegotiatedAt: now }) };
}

export function cancelRenegotiation(s: State, id: string, actorId: string, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  const r = o ? pendingNegotiation(o) : undefined;
  if (!o || o.closedAt || !r || r.byId !== actorId) return s;
  return { ...s, offers: swap(s.offers, id, { ...o, negotiations: o.negotiations.map((n) => (n.id === r.id ? { ...n, decision: "withdrawn" as const, responderId: actorId, decidedAt: now } : n)) }) };
}

/** The outcomes that can settle a disagreement, given what it is about and where the offer stands. */
export function disputeOutcomes(o: Offer, d: OfferDispute): OfferOutcome[] {
  if (d.reason === "notReceived") return ["received", "giveAgain"];
  return o.doneAt ? ["termsStand"] : ["termsStand", "calledOff"];
}

/** What a party last put forward in a disagreement, if anything. */
export function lastResponse(d: OfferDispute, userId: string | undefined) {
  return d.responses.filter((r) => r.userId === userId).pop();
}

/**
 * A disagreement ends only with an explicit outcome both parties accept. One party puts an outcome forward; it
 * applies when the other accepts that same outcome, and until then nothing about the offer changes. Putting
 * forward something else is added to the record, not written over it. Nobody else, admin or not, can settle it.
 */
export function resolveDispute(s: State, id: string, actorId: string, outcome: OfferOutcome, now: number): State {
  const o = s.offers.find((x) => x.id === id);
  const d = o ? openDispute(o) : undefined;
  if (!o || o.closedAt || !d || !partyTo(o, actorId) || !disputeOutcomes(o, d).includes(outcome)) return s;
  if (lastResponse(d, actorId)?.outcome === outcome) return s;
  const other = o.fromId === actorId ? o.takenBy : o.fromId;
  const agreed = lastResponse(d, other)?.outcome === outcome;
  const responses = [...d.responses, { userId: actorId, at: now, outcome }];
  const disputes = o.disputes.map((x) => (x.id === d.id ? { ...x, responses, ...(agreed ? { resolvedAt: now, outcome } : {}) } : x));
  if (!agreed) return { ...s, offers: swap(s.offers, id, { ...o, disputes }) };
  const settled: Offer =
    outcome === "received"
      ? { ...o, disputes, receivedAt: now }
      : outcome === "giveAgain"
        ? { ...o, disputes, deliveredAt: undefined }
        : outcome === "calledOff"
          ? { ...o, disputes, takenBy: undefined, takenAt: undefined, acceptedTerms: undefined }
          : { ...o, disputes };
  return { ...s, offers: swap(s.offers, id, settled) };
}

// ----- promises -----

export function addCommitment(s: State, actorId: string, householdId: string, text: string, due: string, now: number): State {
  if (!isMember(s, householdId, actorId) || !text.trim()) return s;
  return { ...s, commitments: [...s.commitments, { id: uid("c"), householdId, userId: actorId, text: text.trim(), due, createdAt: now, events: [] }] };
}

export function setCommitmentKept(s: State, id: string, actorId: string, kept: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.disputedAt || Boolean(c.keptAt) === kept) return s;
  return { ...s, commitments: swap(s.commitments, id, kept ? { ...c, keptAt: now, missedAt: undefined, renegotiation: undefined, events: event(c, "kept", actorId, now) } : { ...c, keptAt: undefined, events: event(c, "keptUndone", actorId, now) }) };
}

/**
 * The owner acknowledges that a promise did not happen. This, or both sides of a disagreement settling on it, is
 * the only way a promise becomes missed: the date passing only ever makes it overdue.
 */
export function setCommitmentMissed(s: State, id: string, actorId: string, missed: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.keptAt || c.disputedAt || Boolean(c.missedAt) === missed) return s;
  return { ...s, commitments: swap(s.commitments, id, missed ? { ...c, missedAt: now, renegotiation: undefined, events: event(c, "missed", actorId, now) } : { ...c, missedAt: undefined, events: event(c, "missedUndone", actorId, now) }) };
}

/** The owner asks for a new day. Another member agrees before it changes (in a home of one it changes at once). */
export function requestCommitmentChange(s: State, id: string, actorId: string, due: string, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || c.userId !== actorId || c.keptAt || c.missedAt || c.disputedAt || due === c.due || !isMember(s, c.householdId, actorId)) return s;
  if (membersOf(s, c.householdId).length < 2) {
    return { ...s, commitments: swap(s.commitments, id, { ...c, due, originalDue: c.originalDue ?? c.due, renegotiatedAt: now, renegotiation: undefined, events: event(c, "newDayAgreed", actorId, now, { due }) }) };
  }
  return { ...s, commitments: swap(s.commitments, id, { ...c, renegotiation: { due, at: now }, events: event(c, "newDayRequested", actorId, now, { due }) }) };
}

export function answerCommitmentChange(s: State, id: string, actorId: string, accept: boolean, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.renegotiation || c.userId === actorId || !isMember(s, c.householdId, actorId)) return s;
  const next: Commitment = accept
    ? { ...c, due: c.renegotiation.due, originalDue: c.originalDue ?? c.due, renegotiatedAt: now, renegotiation: undefined, events: event(c, "newDayAgreed", actorId, now, { due: c.renegotiation.due }) }
    : {
        ...c,
        renegotiation: undefined,
        disputedAt: now,
        disputedBy: actorId,
        events: [...event(c, "newDayRefused", actorId, now, { due: c.renegotiation.due }), { at: now, byId: actorId, kind: "disputed" as const }],
      };
  return { ...s, commitments: swap(s.commitments, id, next) };
}

export function cancelCommitmentChange(s: State, id: string, actorId: string, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.renegotiation || c.userId !== actorId) return s;
  return { ...s, commitments: swap(s.commitments, id, { ...c, renegotiation: undefined, events: event(c, "requestWithdrawn", actorId, now, { due: c.renegotiation.due }) }) };
}

/** Another member does not agree that a promise was kept. */
export function disputeCommitment(s: State, id: string, actorId: string, now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.keptAt || c.disputedAt || c.userId === actorId || !isMember(s, c.householdId, actorId)) return s;
  return { ...s, commitments: swap(s.commitments, id, { ...c, disputedAt: now, disputedBy: actorId, events: event(c, "disputed", actorId, now) }) };
}

/**
 * Settling a disagreement about a promise takes both sides: its owner and the member who disagreed. One proposes
 * how it should stand (kept, missed, or still open) and it applies only when the other agrees to the same.
 * Proposing something else replaces the proposal; nobody settles it alone, and every step is recorded.
 */
export function settleCommitmentDispute(s: State, id: string, actorId: string, outcome: "kept" | "missed" | "open", now: number): State {
  const c = s.commitments.find((x) => x.id === id);
  if (!c || !c.disputedAt || (actorId !== c.userId && actorId !== c.disputedBy) || !isMember(s, c.householdId, actorId)) return s;
  const r = c.resolution;
  if (r && r.byId === actorId && r.outcome === outcome) return s;
  if (!r || r.byId === actorId || r.outcome !== outcome) {
    return { ...s, commitments: swap(s.commitments, id, { ...c, resolution: { outcome, byId: actorId, at: now }, events: event(c, "resolutionProposed", actorId, now, { outcome }) }) };
  }
  const settled: Commitment = {
    ...c,
    disputedAt: undefined,
    disputedBy: undefined,
    resolution: undefined,
    keptAt: outcome === "kept" ? (c.keptAt ?? now) : undefined,
    missedAt: outcome === "missed" ? now : undefined,
    events: event(c, "resolved", actorId, now, { outcome }),
  };
  return { ...s, commitments: swap(s.commitments, id, settled) };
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

// ----- your own profile -----

export const PROFILE_NAME_MAX = 40;
export const PROFILE_ABOUT_MAX = 160;

/** "Rowan Ellis" gives "RE", "Sam" gives "S": the first letter of the first and last word. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const first = [...words[0]][0] ?? "";
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * A person changes their own display name and short bio; nobody changes anyone else's. The account's id stays the
 * same, so everything recorded under it shows the new name. The picture is the initials of the name: there is no
 * upload. Refused when the name is empty or either text is too long.
 */
export function updateProfile(s: State, actorId: string, userId: string, profile: { name: string; about: string }): State {
  if (actorId !== userId || actorId !== s.meId) return s;
  const u = s.users.find((x) => x.id === userId);
  const name = profile.name.trim().replace(/\s+/g, " ");
  const about = profile.about.trim();
  if (!u || !name || name.length > PROFILE_NAME_MAX || about.length > PROFILE_ABOUT_MAX) return s;
  if (u.name === name && u.about === about) return s;
  return { ...s, users: swap(s.users, userId, { ...u, name, about, initials: initialsOf(name), avatar: "initials" }) };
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
      .filter((t) => !(t.householdId === householdId && t.assigneeId === userId && !t.doneAt && t.day >= today)),
    // A handover that was waiting on them is closed, not erased.
    taskChanges: s.taskChanges.map((c) => (c.householdId === householdId && !c.decision && (c.toAssigneeId === userId || c.requesterId === userId) ? { ...c, decision: "withdrawn" as const, responderId: userId, decidedAt: now } : c)),
    proposals: s.proposals.map((p) => (p.householdId === householdId && p.status === "open" && p.fromId === userId ? { ...p, status: "withdrawn" as const, closedAt: now } : p)),
    // An offer they made or accepted that was not finished is closed, with its record kept: nobody can accept it, and
    // nobody is left waiting on someone who has gone. Settled offers are history and stay exactly as they were.
    offers: s.offers.map((o) => {
      if (o.householdId !== householdId || o.closedAt || (o.fromId !== userId && o.takenBy !== userId) || offerState(o) === "settled") return o;
      return {
        ...o,
        closedAt: now,
        closedBecause: "departed" as const,
        negotiations: o.negotiations.map((n) => (n.decision ? n : { ...n, decision: "withdrawn" as const, responderId: userId, decidedAt: now })),
      };
    }),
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

export function createHousehold(s: State, userId: string, name: string, now: number): State {
  if (!name.trim()) return s;
  const household: Household = {
    id: uid("h"),
    name: name.trim(),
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

export function renameHousehold(s: State, householdId: string, actorId: string, name: string): State {
  if (!isAdmin(s, householdId, actorId) || !name.trim()) return s;
  return {
    ...s,
    households: s.households.map((h) => (h.id === householdId ? { ...h, name: name.trim() } : h)),
  };
}

export function newInviteCode(s: State, householdId: string, actorId: string): State {
  if (!isAdmin(s, householdId, actorId)) return s;
  return { ...s, households: s.households.map((h) => (h.id === householdId ? { ...h, inviteCode: makeInviteCode(h.name) } : h)) };
}
