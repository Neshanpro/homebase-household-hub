import type { Commitment, CommitmentEvent, Offer, OfferDispute, OfferNegotiation, OfferTerms, State, Task, TaskChange } from "./types";

// Brings data saved by an earlier version of the app up to the current shape. Pure: saved data in, State out,
// or null when the data cannot be read safely. Nothing is ever dropped: every household, membership,
// responsibility, offer, promise, thank-you and agreement that was saved comes through, and each field that is
// new gets an explicit starting value here.

export const CURRENT = 5;

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === "string" && x.length > 0;
/** A list of records that each carry the given text fields. */
const rows = (x: unknown, ...keys: string[]): x is Rec[] => Array.isArray(x) && x.every((r) => isRec(r) && keys.every((k) => str(r[k])));
const num = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : undefined);

const termsOf = (o: Rec): OfferTerms => ({
  title: String(o.title),
  description: str(o.description) ? o.description : undefined,
  reward: str(o.reward) ? o.reward : undefined,
  deadline: str(o.deadline) ? o.deadline : undefined,
});

function task(t: Rec): Task {
  const { handover: _handover, ...rest } = t;
  const id = String(t.id);
  const templateId = str(t.templateId) ? t.templateId : undefined;
  // A task made from a template was named after the day it was scheduled for.
  const fromId = templateId && id.startsWith(`t-${templateId}-`) ? id.slice(`t-${templateId}-`.length) : undefined;
  return {
    ...(rest as unknown as Task),
    // Before suggestions existed, every task was simply its assignee's.
    status: t.status === "proposed" || t.status === "declined" ? t.status : "agreed",
    proposedBy: str(t.proposedBy) ? t.proposedBy : String(t.assigneeId),
    scheduledDay: templateId ? (str(t.scheduledDay) ? t.scheduledDay : (fromId ?? String(t.day))) : undefined,
  };
}

/** The single pending handover the last version kept on the task becomes the first record of its history. */
function changesFrom(tasks: Rec[]): TaskChange[] {
  const out: TaskChange[] = [];
  for (const t of tasks) {
    const h = t.handover;
    if (!isRec(h) || !str(h.toId)) continue;
    out.push({
      id: `ch-${String(t.id)}-m`, householdId: String(t.householdId), taskId: String(t.id), kind: "handover", requesterId: String(t.assigneeId),
      fromAssigneeId: String(t.assigneeId), fromDay: String(t.day), toAssigneeId: h.toId, toDay: String(t.day), requestedAt: num(h.at) ?? 0,
    });
  }
  return out;
}

function offer(o: Rec): Offer {
  const { renegotiation, disputedAt, resolvedBy, resolvedAt, ...rest } = o;
  const id = String(o.id);
  const taken = str(o.takenBy) ? o.takenBy : undefined;
  const negotiations: OfferNegotiation[] = Array.isArray(o.negotiations) ? (o.negotiations as OfferNegotiation[]) : [];
  // Before outcomes were named, "it's sorted" meant the plain reading: the reward did arrive, or the agreed terms stand.
  const disputes: OfferDispute[] = (Array.isArray(o.disputes) ? (o.disputes as OfferDispute[]) : []).map((d) => {
    const plain = d.reason === "notReceived" ? ("received" as const) : ("termsStand" as const);
    return { ...d, responses: d.responses.map((r) => ({ ...r, outcome: r.outcome ?? plain })), outcome: d.resolvedAt ? (d.outcome ?? plain) : undefined };
  });
  if (isRec(renegotiation) && str(renegotiation.byId) && !Array.isArray(o.negotiations)) {
    negotiations.push({ id: `n-${id}-m`, byId: renegotiation.byId, at: num(renegotiation.at) ?? 0, terms: str(renegotiation.title) ? termsOf(renegotiation) : termsOf(o), release: renegotiation.release === true ? true : undefined });
  }
  const opened = num(disputedAt);
  if (opened !== undefined && !Array.isArray(o.disputes)) {
    const refused = num(o.receiptRefusedAt);
    const notReceived = refused !== undefined && refused >= opened;
    const closed = num(resolvedAt);
    disputes.push({
      id: `d-${id}-m`,
      openedBy: notReceived ? (taken ?? String(o.fromId)) : String(o.fromId),
      openedAt: opened,
      reason: notReceived ? "notReceived" : "changeRefused",
      // The old data kept who had said it was sorted, not when: the closing time, or the opening time, stands in.
      responses: (Array.isArray(resolvedBy) ? resolvedBy.filter(str) : []).map((userId) => ({ userId, at: closed ?? opened, outcome: notReceived ? ("received" as const) : ("termsStand" as const) })),
      resolvedAt: closed !== undefined && closed >= opened ? closed : undefined,
      outcome: closed !== undefined && closed >= opened ? (notReceived ? "received" : "termsStand") : undefined,
    });
  }
  return {
    ...(rest as unknown as Offer),
    // An accepted offer saved before acceptance times were kept takes the time it was made.
    takenAt: taken ? (num(o.takenAt) ?? num(o.createdAt) ?? 0) : undefined,
    // The terms as first accepted were not kept apart before now; the terms on record are the best account of them.
    acceptedTerms: taken ? (isRec(o.acceptedTerms) ? (o.acceptedTerms as unknown as OfferTerms) : termsOf(o)) : undefined,
    negotiations,
    disputes,
  };
}

function commitment(c: Rec): Commitment {
  if (Array.isArray(c.events)) return c as unknown as Commitment;
  // What the old fields record becomes the start of the history.
  const owner = String(c.userId);
  const events: CommitmentEvent[] = [];
  const add = (at: unknown, kind: CommitmentEvent["kind"], byId: string, more: Partial<CommitmentEvent> = {}) => {
    const t = num(at);
    if (t !== undefined) events.push({ at: t, byId, kind, ...more });
  };
  add(c.renegotiatedAt, "newDayAgreed", owner, { due: String(c.due) });
  if (isRec(c.renegotiation) && str(c.renegotiation.due)) add(c.renegotiation.at, "newDayRequested", owner, { due: c.renegotiation.due });
  add(c.keptAt, "kept", owner);
  add(c.missedAt, "missed", owner);
  add(c.disputedAt, "disputed", str(c.disputedBy) ? c.disputedBy : owner);
  return { ...(c as unknown as Commitment), events: events.sort((a, b) => a.at - b.at) };
}

/** Saved data of any earlier version, brought to the current shape. Null when it cannot be read safely. */
export function migrate(raw: unknown): State | null {
  if (!isRec(raw)) return null;
  const v = raw.v;
  if (v !== 1 && v !== 2 && v !== 3 && v !== 4 && v !== CURRENT) return null;
  if (!str(raw.meId)) return null;
  if (raw.activeHouseholdId !== null && !str(raw.activeHouseholdId)) return null;
  if (!rows(raw.users, "id", "name") || !rows(raw.households, "id", "name") || !rows(raw.memberships, "id", "userId", "householdId", "role")) return null;
  if (!rows(raw.tasks, "id", "householdId", "title", "assigneeId", "day") || !rows(raw.offers, "id", "householdId", "fromId", "title")) return null;
  if (!rows(raw.commitments, "id", "householdId", "userId", "text", "due") || !rows(raw.thanks, "id", "householdId", "fromId", "toId")) return null;
  if (!rows(raw.agreements, "householdId") || !raw.agreements.every((a) => Array.isArray(a.clauses) && Array.isArray(a.signatures) && num(a.version) !== undefined)) return null;
  if (!raw.users.some((u) => u.id === raw.meId)) return null;
  // Lists that did not exist in the first version start empty; if present they must be lists.
  for (const key of ["templates", "proposals", "taskChanges"] as const) {
    if (raw[key] !== undefined && !rows(raw[key], "id", "householdId")) return null;
  }
  if (raw.offerMarks !== undefined && !rows(raw.offerMarks, "offerId", "userId", "kind")) return null;
  if (v === CURRENT) return Array.isArray(raw.offerMarks) ? (raw as unknown as State) : null;

  const base = raw as unknown as State;
  return {
    v: CURRENT,
    meId: raw.meId,
    activeHouseholdId: raw.activeHouseholdId as string | null,
    users: base.users,
    households: base.households,
    // Availability is new and optional: unset means the member has not said.
    memberships: base.memberships,
    templates: base.templates ?? [],
    tasks: raw.tasks.map(task),
    taskChanges: [...(base.taskChanges ?? []), ...changesFrom(raw.tasks)],
    offers: raw.offers.map(offer),
    // Saving an offer and putting one aside are new in version 5: nobody has marked anything yet.
    offerMarks: base.offerMarks ?? [],
    commitments: raw.commitments.map(commitment),
    thanks: base.thanks,
    // Earlier versions and the proposal behind the current one were not kept before: the history starts here.
    agreements: base.agreements.map((a) => ({ ...a, history: Array.isArray(a.history) ? a.history : [] })),
    proposals: base.proposals ?? [],
  };
}
