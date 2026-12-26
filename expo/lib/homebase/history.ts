// The record of what happened to a task, a promise or an offer, oldest first, in plain words. Each function only
// reads the append-only records (State.taskChanges, Commitment.events, Offer.negotiations and disputes): nothing
// here is stored, so a history can never drift from the records it is read from.

import { shortDay } from "./format";
import { taskTrail } from "./logic";
import type { Commitment, Offer, OfferOutcome, OfferTerms, State, Task } from "./types";

export interface Entry {
  key: string;
  /** When it happened, ms. Absent only for something still waiting for an answer. */
  at?: number;
  title: string;
  detail?: string;
  tone?: "neutral" | "accent" | "success" | "warning" | "coral";
}

/** How a person is named: "You" for the reader, a first name for anyone else. */
export type Namer = (userId: string | undefined) => string;

const lower = (name: string) => (name === "You" ? "you" : name);
const inOrder = (entries: Entry[]) =>
  entries.map((e, i) => ({ e, i })).sort((a, b) => (a.e.at ?? Infinity) - (b.e.at ?? Infinity) || a.i - b.i).map((x) => x.e);

/** Who a task was first with, and on which day, before any handover or move: read from the oldest request. */
export function originalAssignment(s: State, t: Task): { assigneeId: string; day: string } {
  const first = taskTrail(s, t.id)[0];
  return first ? { assigneeId: first.fromAssigneeId, day: first.fromDay } : { assigneeId: t.assigneeId, day: t.day };
}

/** Every handover and change of day asked of a task, with who asked, who answered and how, then its finish. */
export function taskHistory(s: State, taskId: string, name: Namer): Entry[] {
  const t = s.tasks.find((x) => x.id === taskId);
  if (!t) return [];
  const out: Entry[] = [];
  for (const c of taskTrail(s, taskId)) {
    const from = lower(name(c.fromAssigneeId));
    const to = lower(name(c.toAssigneeId));
    if (c.kind === "move") {
      out.push({ key: c.id, at: c.requestedAt, title: `${name(c.requesterId)} moved it to ${shortDay(c.toDay)}`, detail: `From ${shortDay(c.fromDay)}. It stayed with ${from}.` });
      continue;
    }
    out.push({ key: `${c.id}-ask`, at: c.requestedAt, title: `${name(c.requesterId)} asked ${to} to take it over`, detail: `For ${shortDay(c.fromDay)}. It stayed with ${from} until answered.`, tone: "accent" });
    if (c.decision === "accepted") out.push({ key: `${c.id}-answer`, at: c.decidedAt, title: `${name(c.responderId)} accepted`, detail: `It passed from ${from} to ${to}, still for ${shortDay(c.toDay)}.`, tone: "success" });
    else if (c.decision === "declined") out.push({ key: `${c.id}-answer`, at: c.decidedAt, title: `${name(c.responderId)} declined`, detail: `It stayed with ${from}.` });
    else if (c.decision === "withdrawn") out.push({ key: `${c.id}-answer`, at: c.decidedAt, title: `${name(c.responderId)} took the request back`, detail: `It stayed with ${from}.` });
    else out.push({ key: `${c.id}-wait`, title: `Waiting for ${to} to answer`, detail: `Until then it is still with ${from}.`, tone: "coral" });
  }
  if (t.doneAt) out.push({ key: "done", at: t.doneAt, title: `${name(t.assigneeId)} finished it`, tone: "success" });
  return inOrder(out);
}

const STANDS = { kept: "kept", missed: "not having happened", open: "still open" } as const;

/**
 * Everything recorded about a promise: when it was made, each request for a new day and its answer, each
 * recorded outcome, and each step of a disagreement. A day passing is not an event, so overdue never appears here.
 */
export function commitmentHistory(c: Commitment, name: Namer): Entry[] {
  const out: Entry[] = [{ key: "made", at: c.createdAt, title: `${name(c.userId)} promised this for ${shortDay(c.originalDue ?? c.due)}` }];
  c.events.forEach((e, i) => {
    const who = name(e.byId);
    const day = e.due ? shortDay(e.due) : "";
    const entry: Omit<Entry, "key" | "at"> =
      e.kind === "newDayRequested"
        ? { title: `${who} asked to move it to ${day}`, detail: "The day stayed as it was until someone else answered.", tone: "accent" }
        : e.kind === "newDayAgreed"
          ? e.byId === c.userId
            ? { title: `${who} moved it to ${day}`, detail: "Nobody else lived here to ask." }
            : { title: `${who} agreed to ${day}`, detail: "The promise moved to that day.", tone: "success" }
          : e.kind === "newDayRefused"
            ? { title: `${who} didn't agree to ${day}`, detail: "The day stayed as it was." }
            : e.kind === "requestWithdrawn"
              ? { title: `${who} took the request for ${day} back` }
              : e.kind === "kept"
                ? { title: `${who} marked it as kept`, tone: "success" }
                : e.kind === "keptUndone"
                  ? { title: `${who} marked it as not kept yet` }
                  : e.kind === "missed"
                    ? { title: `${who} recorded that it didn't happen` }
                    : e.kind === "missedUndone"
                      ? { title: `${who} opened it again` }
                      : e.kind === "disputed"
                        ? { title: `${who} disagreed with how it stood`, detail: "It stays disputed until both agree on an outcome.", tone: "warning" }
                        : e.kind === "resolutionProposed"
                          ? { title: `${who} suggested recording it as ${STANDS[e.outcome ?? "open"]}`, detail: "It applies only if the other person agrees." }
                          : { title: `${who} agreed. Settled by both as ${STANDS[e.outcome ?? "open"]}`, tone: "success" };
    out.push({ key: `e${i}`, at: e.at, ...entry });
  });
  // Promises recorded before events were kept carry only their dates: read those, so nothing is left out.
  const has = (...kinds: string[]) => c.events.some((e) => kinds.includes(e.kind));
  if (c.renegotiatedAt && !has("newDayAgreed")) out.push({ key: "f-moved", at: c.renegotiatedAt, title: `Moved by agreement to ${shortDay(c.due)}`, tone: "success" });
  if (c.keptAt && !has("kept", "resolved")) out.push({ key: "f-kept", at: c.keptAt, title: `${name(c.userId)} marked it as kept`, tone: "success" });
  if (c.missedAt && !has("missed", "resolved")) out.push({ key: "f-missed", at: c.missedAt, title: `${name(c.userId)} recorded that it didn't happen` });
  return inOrder(out);
}

export const OUTCOME: Record<OfferOutcome, string> = {
  received: "the reward was received",
  giveAgain: "the reward is given again",
  termsStand: "the agreed terms stand",
  calledOff: "the agreement is called off",
};

const termsLine = (t: OfferTerms) => [t.title, `In return: ${t.reward ?? "nothing"}`, `By: ${t.deadline ? shortDay(t.deadline) : "no set day"}`].join(" · ");

/** An offer from first asked to settled: each lifecycle step, every request to change the terms and its answer, every dispute step. */
export function offerHistory(o: Offer, name: Namer): Entry[] {
  const cap = (id: string | undefined) => name(id);
  const out: Entry[] = [{ key: "offered", at: o.createdAt, title: `${cap(o.fromId)} offered`, detail: o.takenAt ? undefined : termsLine(o) }];
  if (o.takenAt) out.push({ key: "accepted", at: o.takenAt, title: `${cap(o.takenBy)} accepted`, detail: o.acceptedTerms ? termsLine(o.acceptedTerms) : undefined, tone: "accent" });
  if (o.doneAt) out.push({ key: "done", at: o.doneAt, title: `${cap(o.takenBy)} finished the task`, tone: "success" });
  if (o.deliveredAt) out.push({ key: "delivered", at: o.deliveredAt, title: `${cap(o.fromId)} marked the reward as given` });
  if (o.receiptRefusedAt) out.push({ key: "refused", at: o.receiptRefusedAt, title: `${cap(o.takenBy)} marked it as not received`, detail: "That opened a disagreement.", tone: "warning" });
  if (o.receivedAt) out.push({ key: "received", at: o.receivedAt, title: `${cap(o.takenBy)} confirmed the reward was received`, tone: "success" });
  for (const n of o.negotiations) {
    out.push({ key: `${n.id}-ask`, at: n.at, title: `${cap(n.byId)} asked to ${n.release ? "call it off" : "change the terms"}`, detail: n.release ? "The agreed terms stayed in force until answered." : termsLine(n.terms), tone: "accent" });
    if (n.decision === "accepted") out.push({ key: `${n.id}-answer`, at: n.decidedAt, title: n.release ? `Called off, agreed by ${lower(name(n.responderId))}` : "Terms changed by agreement", detail: n.release ? undefined : `${cap(n.responderId)} agreed.`, tone: "success" });
    if (n.decision === "declined") out.push({ key: `${n.id}-answer`, at: n.decidedAt, title: `${cap(n.responderId)} didn't agree to the change`, detail: "The agreed terms stood, and a disagreement was opened.", tone: "warning" });
    if (n.decision === "withdrawn") out.push({ key: `${n.id}-answer`, at: n.decidedAt, title: `${cap(n.responderId)} took the request back` });
  }
  for (const d of o.disputes) {
    d.responses.forEach((x, i) => out.push({ key: `${d.id}-r${i}`, at: x.at, title: `${cap(x.userId)} suggested: ${OUTCOME[x.outcome]}`, detail: "It applies only if the other person agrees." }));
    if (d.outcome) out.push({ key: `${d.id}-settled`, at: d.resolvedAt, title: `Settled by both: ${OUTCOME[d.outcome]}`, tone: "success" });
  }
  return inOrder(out);
}
