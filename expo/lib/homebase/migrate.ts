import type { Commitment, CommitmentEvent, Offer, OfferDispute, OfferNegotiation, OfferTerms, State, Task, TaskChange } from "./types";

// Brings data saved by an earlier version of the app up to the current shape. Pure: saved data in, State out,
// or null when the data cannot be read safely. Nothing is ever dropped: every household, membership,
// responsibility, offer, promise, thank-you and agreement that was saved comes through, and each field that is
// new gets an explicit starting value here.

export const CURRENT = 7;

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
    status: t.status === "proposed" || t.status === "declined" || t.status === "withdrawn" ? t.status : "agreed",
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

const ROLES = ["admin", "member"];
const TASK_STATUS = ["proposed", "agreed", "declined", "withdrawn"];
const TEMPLATE_STATUS = ["proposed", "agreed", "declined", "ended", "withdrawn"];
const PROPOSAL_STATUS = ["open", "approved", "rejected", "withdrawn"];
const LEVELS = ["limited", "usual", "more"];
const optNum = (x: unknown) => x === undefined || num(x) !== undefined;
const optStr = (x: unknown) => x === undefined || typeof x === "string";
const list = (x: unknown): x is unknown[] => Array.isArray(x);

/**
 * Whether data already in the current shape can be trusted by the rules and screens: every record has the
 * fields they read, with the right kinds of value. Checked for data of every version once it has been brought
 * to the current shape, the current version included, so a damaged save is refused rather than half-shown.
 */
export function valid(s: State): boolean {
  if (s.v !== CURRENT || (s.workspace !== "demo" && s.workspace !== "account")) return false;
  if (!str(s.meId) || !s.users.some((u) => u.id === s.meId)) return false;
  if (s.activeHouseholdId !== null && !s.households.some((h) => h.id === s.activeHouseholdId)) return false;
  const u = s.users as unknown as Rec[];
  if (!u.every((x) => typeof x.name === "string" && typeof x.initials === "string" && typeof x.color === "string" && typeof x.about === "string" && num(x.since) !== undefined)) return false;
  if (!(s.households as unknown as Rec[]).every((h) => str(h.inviteCode) && num(h.createdAt) !== undefined)) return false;
  if (!(s.memberships as unknown as Rec[]).every((m) => ROLES.includes(String(m.role)) && num(m.joinedAt) !== undefined && optNum(m.leftAt) && (m.availability === undefined || LEVELS.includes(String(m.availability))) && (m.adjustment === undefined || (isRec(m.adjustment) && LEVELS.includes(String(m.adjustment.level)) && str(m.adjustment.until))))) return false;
  if (!(s.templates as unknown as Rec[]).every((t) => str(t.title) && str(t.assigneeId) && str(t.proposedBy) && str(t.startDay) && TEMPLATE_STATUS.includes(String(t.status)) && isRec(t.repeat) && str(t.repeat.kind) && optStr(t.endDay) && optStr(t.through))) return false;
  if (!(s.tasks as unknown as Rec[]).every((t) => TASK_STATUS.includes(String(t.status)) && str(t.proposedBy) && optNum(t.doneAt) && (t.appreciatedBy === undefined || list(t.appreciatedBy)))) return false;
  if (!(s.taskChanges as unknown as Rec[]).every((c) => str(c.taskId) && (c.kind === "handover" || c.kind === "move") && str(c.requesterId) && str(c.fromAssigneeId) && str(c.toAssigneeId) && str(c.fromDay) && str(c.toDay) && num(c.requestedAt) !== undefined)) return false;
  if (!(s.offers as unknown as Rec[]).every((o) => num(o.createdAt) !== undefined && list(o.negotiations) && o.negotiations.every((n) => isRec(n) && str(n.id) && str(n.byId) && isRec(n.terms)) && list(o.disputes) && o.disputes.every((d) => isRec(d) && str(d.id) && str(d.openedBy) && list(d.responses) && d.responses.every((r) => isRec(r) && str(r.userId) && str(r.outcome))))) return false;
  if (!(s.offerMarks as unknown as Rec[]).every((m) => m.kind === "saved" || m.kind === "hidden")) return false;
  if (!(s.commitments as unknown as Rec[]).every((c) => num(c.createdAt) !== undefined && list(c.events) && c.events.every((e) => isRec(e) && str(e.kind) && str(e.byId) && num(e.at) !== undefined))) return false;
  if (!(s.thanks as unknown as Rec[]).every((k) => typeof k.message === "string" && num(k.at) !== undefined)) return false;
  if (!(s.agreements as unknown as Rec[]).every((a) => rows(a.clauses, "id", "title") && a.clauses.every((c) => typeof c.body === "string") && list(a.signatures) && a.signatures.every((x) => isRec(x) && str(x.userId) && num(x.version) !== undefined) && list(a.history) && a.history.every((h) => isRec(h) && num(h.version) !== undefined && list(h.clauses)))) return false;
  if (!(s.proposals as unknown as Rec[]).every((p) => str(p.fromId) && str(p.title) && typeof p.body === "string" && PROPOSAL_STATUS.includes(String(p.status)) && list(p.votes) && p.votes.every((v) => isRec(v) && str(v.userId) && typeof v.approve === "boolean"))) return false;
  return true;
}

/** The example person's name before version 7. It was a real person's name, so the examples now use a made-up one. */
const OLD_EXAMPLE_NAME = "Neshan";
const EXAMPLE_NAME = "Rowan Ellis";

/**
 * Version 7, from any earlier version (version 6 was the same shape and was only ever saved by a test build).
 * - A household is known by its name alone, so a door number kept apart before is folded into the name and
 *   nothing shown changes.
 * - The data says what it is: everything saved before version 6 came from the examples, so it is the demo.
 * - The example person still carrying the old example name gets the made-up one; a name the person typed
 *   themselves is left alone.
 * - A disagreement left open when one of its two people left the household is closed as unresolved, at the time
 *   they left, and is never recorded as agreed.
 */
function toV7(s: State, raw: Rec): State {
  const households = (raw.households as Rec[]).map((h) => {
    const { number, ...rest } = h;
    return { ...rest, name: str(number) ? `${number} ${String(h.name)}` : String(h.name) } as unknown as State["households"][number];
  });
  const workspace: State["workspace"] = raw.workspace === "account" ? "account" : "demo";
  const users = s.users.map((u) => {
    if (workspace !== "demo") return u;
    if (u.id === "u-asha" && u.name === OLD_EXAMPLE_NAME) return { ...u, name: EXAMPLE_NAME, initials: "RE" };
    return u.about.includes(`${OLD_EXAMPLE_NAME}'s partner`) ? { ...u, about: u.about.replace(`${OLD_EXAMPLE_NAME}'s partner`, "Rowan's partner") } : u;
  });
  const leftAt = (userId: string | undefined, householdId: string): number | undefined => {
    if (!userId || s.memberships.some((m) => m.userId === userId && m.householdId === householdId && !m.leftAt)) return undefined;
    const stays = s.memberships.filter((m) => m.userId === userId && m.householdId === householdId && m.leftAt);
    return stays.length ? Math.max(...stays.map((m) => m.leftAt ?? 0)) : 0;
  };
  return {
    ...s,
    workspace,
    users,
    households,
    offers: s.offers.map((o) => (o.closedAt && o.disputes.some((d) => !d.resolvedAt && !d.closedAt) ? { ...o, disputes: o.disputes.map((d) => (d.resolvedAt || d.closedAt ? d : { ...d, closedAt: o.closedAt, closedBecause: "departed" as const })) } : o)),
    commitments: s.commitments.map((c) => {
      if (!c.disputedAt || c.closedAt) return c;
      const owner = leftAt(c.userId, c.householdId);
      const other = leftAt(c.disputedBy, c.householdId);
      if (owner === undefined && other === undefined) return c;
      const at = Math.max(owner ?? 0, other ?? 0, c.disputedAt);
      const byId = owner !== undefined ? c.userId : String(c.disputedBy);
      return { ...c, closedAt: at, closedBecause: "departed" as const, resolution: undefined, events: [...c.events, { at, byId, kind: "closedUnresolved" as const }] };
    }),
  };
}

function read(raw: unknown): State | null {
  if (!isRec(raw)) return null;
  const v = raw.v;
  if (v !== 1 && v !== 2 && v !== 3 && v !== 4 && v !== 5 && v !== 6 && v !== CURRENT) return null;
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
  // From version 5 on these lists are always saved: their absence means the save is damaged, not old.
  if ((v === 5 || v === 6 || v === CURRENT) && !(Array.isArray(raw.offerMarks) && Array.isArray(raw.templates) && Array.isArray(raw.proposals) && Array.isArray(raw.taskChanges))) return null;
  if ((v === 6 || v === CURRENT) && raw.workspace !== "demo" && raw.workspace !== "account") return null;
  // Data already in the current shape is checked and handed back as it is: nothing is rebuilt or defaulted.
  if (v === CURRENT) return valid(raw as unknown as State) ? (raw as unknown as State) : null;

  const base = raw as unknown as State;
  const shaped: State = {
    v: CURRENT,
    workspace: "demo",
    meId: raw.meId,
    // A household being looked at that is no longer in the data is nobody's home: the person chooses one again.
    activeHouseholdId: raw.households.some((h) => h.id === raw.activeHouseholdId) ? (raw.activeHouseholdId as string) : null,
    // A bio, initials and a colour are always text; one missing from an old save starts empty.
    users: raw.users.map((u) => ({ ...u, initials: typeof u.initials === "string" ? u.initials : "", color: typeof u.color === "string" ? u.color : "#9DB2EE", about: typeof u.about === "string" ? u.about : "", since: num(u.since) ?? 0 })) as unknown as State["users"],
    households: base.households,
    // Availability is optional: unset means the member has not said.
    memberships: base.memberships,
    templates: base.templates ?? [],
    tasks: raw.tasks.map(task),
    taskChanges: [...(base.taskChanges ?? []), ...changesFrom(raw.tasks)],
    offers: raw.offers.map(offer),
    // Saving an offer and putting one aside came in version 5: before it, nobody had marked anything.
    offerMarks: base.offerMarks ?? [],
    commitments: raw.commitments.map(commitment),
    thanks: base.thanks,
    // Earlier versions and the proposal behind the current one were not kept before: the history starts here.
    agreements: base.agreements.map((a) => ({ ...a, history: Array.isArray(a.history) ? a.history : [] })),
    proposals: base.proposals ?? [],
  };
  const next = toV7(shaped, raw);
  return valid(next) ? next : null;
}

/**
 * Saved data of any version, brought to the current shape and checked. Null when it cannot be read safely:
 * the caller then leaves the saved original exactly where it is.
 */
export function migrate(raw: unknown): State | null {
  try {
    return read(raw);
  } catch {
    return null;
  }
}
