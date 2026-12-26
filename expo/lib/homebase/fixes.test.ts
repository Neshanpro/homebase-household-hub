import { describe, expect, test } from "bun:test";

import { CALDER, ME, seed } from "./fixture";
import * as L from "./logic";
import { migrate } from "./migrate";
import type { State } from "./types";
import { applyWithUndo } from "./undo";

const NOW = new Date(2026, 11, 23, 10, 30).getTime();
const TODAY = L.dayKey(NOW);
const s0 = () => seed(NOW);
const offer = (s: State, id: string) => s.offers.find((o) => o.id === id)!;

describe("undo reverses only its own change", () => {
  const holder = (start: State) => {
    let state = start;
    return { read: () => state, write: (next: State) => void (state = next) };
  };

  test("undo straight after a change puts things back", () => {
    const h = holder(s0());
    const before = h.read();
    const r = applyWithUndo(h.read, h.write, (s) => L.setCommitmentKept(s, "c-1", ME, true, NOW));
    expect(r.changed).toBe(true);
    expect(r.undo()).toBe(true);
    expect(h.read()).toBe(before);
  });

  test("undo after a later change does nothing, so the later change is not wiped", () => {
    const h = holder(s0());
    const first = applyWithUndo(h.read, h.write, (s) => L.setCommitmentKept(s, "c-1", ME, true, NOW));
    // A task is ticked while the Undo is still on screen.
    const task = h.read().tasks.find((t) => t.householdId === CALDER && t.assigneeId === ME && t.day === TODAY && !t.doneAt && t.status === "agreed")!;
    applyWithUndo(h.read, h.write, (s) => L.toggleTask(s, task.id, ME, NOW + 1000));
    const after = h.read();
    expect(first.undo()).toBe(false);
    expect(h.read()).toBe(after);
    expect(h.read().tasks.find((t) => t.id === task.id)?.doneAt).toBe(NOW + 1000);
    expect(h.read().commitments.find((c) => c.id === "c-1")?.keptAt).toBe(NOW);
  });

  test("a refused change has nothing to undo", () => {
    const h = holder(s0());
    const r = applyWithUndo(h.read, h.write, (s) => s);
    expect(r.changed).toBe(false);
    expect(r.undo()).toBe(false);
  });
});

describe("offers when someone leaves", () => {
  test("an open offer from a removed member is closed and cannot be accepted", () => {
    const s = L.removeMember(s0(), CALDER, ME, "u-kofi", NOW);
    expect(L.offerState(offer(s, "o-1"))).toBe("closed");
    expect(L.takeOffer(s, "o-1", ME, NOW)).toBe(s);
    expect(L.takeOffer(s, "o-1", "u-bea", NOW)).toBe(s);
    expect(L.offerBucket(offer(s, "o-1"))).toBe("done");
  });

  test("an offer cannot be accepted from someone who is not an active member, even without the tidy-up", () => {
    const base = s0();
    const gone: State = { ...base, memberships: base.memberships.map((m) => (m.userId === "u-kofi" && m.householdId === CALDER ? { ...m, leftAt: NOW } : m)) };
    expect(L.takeOffer(gone, "o-1", ME, NOW)).toBe(gone);
  });

  test("unfinished accepted offers with them are closed, with their record kept, and nobody is left waiting", () => {
    const base = s0();
    const s = L.removeMember(base, CALDER, ME, "u-kofi", NOW);
    // o-10: mine, accepted by Kofi, with a change request of his still waiting for me.
    const closed = offer(s, "o-10");
    expect(L.offerState(closed)).toBe("closed");
    expect(closed).toMatchObject({ closedAt: NOW, closedBecause: "departed", takenBy: "u-kofi", acceptedTerms: offer(base, "o-10").acceptedTerms });
    expect(closed.negotiations.length).toBe(offer(base, "o-10").negotiations.length);
    expect(L.pendingNegotiation(closed)).toBeUndefined();
    expect(L.waitingOn(s, CALDER, ME).some((w) => "offer" in w && (w.offer.fromId === "u-kofi" || w.offer.takenBy === "u-kofi"))).toBe(false);
    // Nothing more can be done to it.
    expect(L.completeOffer(s, "o-10", "u-kofi", NOW)).toBe(s);
    expect(L.requestRenegotiation(s, "o-10", ME, "release", NOW)).toBe(s);
    expect(L.withdrawOffer(s, "o-10", ME)).toBe(s);
  });

  test("finished history with them is not touched, and other people's offers carry on", () => {
    const base = s0();
    const s = L.removeMember(base, CALDER, ME, "u-kofi", NOW);
    expect(offer(s, "o-6")).toEqual(offer(base, "o-6"));
    expect(L.offerState(offer(s, "o-6"))).toBe("settled");
    expect(offer(s, "o-2")).toEqual(offer(base, "o-2"));
    expect(s.offers.length).toBe(base.offers.length);
  });

  test("leaving by yourself closes your own open and unfinished offers too", () => {
    const s = L.leaveHousehold(s0(), CALDER, "u-bea", NOW);
    expect(L.offerState(offer(s, "o-2"))).toBe("closed");
    expect(L.offerState(offer(s, "o-9"))).toBe("closed");
    expect(L.offerState(offer(s, "o-7"))).toBe("settled");
  });
});

describe("what waits for a reply", () => {
  test("a disputed promise where the other person has suggested an outcome waits for me", () => {
    // Tomás disputes that I kept a promise, then suggests recording it as still open.
    let s = L.setCommitmentKept(s0(), "c-1", ME, true, NOW);
    s = L.disputeCommitment(s, "c-1", "u-tomas", NOW + 1);
    expect(L.waitingOn(s, CALDER, ME).some((w) => w.kind === "settle")).toBe(false);
    s = L.settleCommitmentDispute(s, "c-1", "u-tomas", "open", NOW + 2);
    const mine = L.waitingOn(s, CALDER, ME).filter((w) => w.kind === "settle");
    expect(mine.length).toBe(1);
    expect(mine[0]).toMatchObject({ key: "settle-c-1" });
    // It does not wait on the person who suggested it, nor on anyone outside the disagreement.
    expect(L.waitingOn(s, CALDER, "u-tomas").some((w) => w.kind === "settle")).toBe(false);
    expect(L.waitingOn(s, CALDER, "u-bea").some((w) => w.kind === "settle")).toBe(false);
    // Suggesting something else passes it back; agreeing ends it.
    const countered = L.settleCommitmentDispute(s, "c-1", ME, "kept", NOW + 3);
    expect(L.waitingOn(countered, CALDER, ME).some((w) => w.kind === "settle")).toBe(false);
    expect(L.waitingOn(countered, CALDER, "u-tomas").some((w) => w.kind === "settle")).toBe(true);
    const agreed = L.settleCommitmentDispute(s, "c-1", ME, "open", NOW + 3);
    expect(L.waitingOn(agreed, CALDER, ME).some((w) => w.kind === "settle")).toBe(false);
  });
});

describe("weeks further ahead", () => {
  test("looking at a later week makes its repeating tasks, once", () => {
    const s = s0();
    const far = L.shiftDay(TODAY, 40);
    const weekly = s.templates.find((t) => t.id === "r-bins")!;
    expect(s.tasks.some((t) => t.templateId === "r-bins" && t.day > L.shiftDay(TODAY, L.HORIZON))).toBe(false);
    const filled = L.materialise(s, TODAY, far);
    const later = filled.tasks.filter((t) => t.templateId === "r-bins" && t.day > L.shiftDay(TODAY, L.HORIZON));
    expect(later.length).toBeGreaterThanOrEqual(3);
    expect(later.every((t) => t.day <= far && L.occursOn(weekly, t.day) && t.id === `t-r-bins-${t.day}`)).toBe(true);
    // Asking again, or for a nearer day, adds nothing.
    expect(L.materialise(filled, TODAY, far)).toBe(filled);
    expect(L.materialise(filled, TODAY)).toBe(filled);
    expect(L.materialise(filled, TODAY, L.shiftDay(TODAY, 20))).toBe(filled);
    expect(new Set(filled.tasks.map((t) => t.id)).size).toBe(filled.tasks.length);
  });

  test("it never runs past a year, and proposed or ended templates still make nothing", () => {
    const s = L.materialise(s0(), TODAY, L.shiftDay(TODAY, 5000));
    const last = s.tasks.map((t) => t.day).sort().pop()!;
    expect(last <= L.shiftDay(TODAY, L.FAR)).toBe(true);
    expect(s.tasks.some((t) => t.templateId === "r-post" || t.templateId === "r-oven")).toBe(false);
    const ended = L.endTemplate(s0(), "r-bins", ME, NOW);
    expect(L.materialise(ended, TODAY, L.shiftDay(TODAY, 60)).tasks.some((t) => t.templateId === "r-bins" && t.day > TODAY)).toBe(false);
  });
});

describe("the offers list a household opens on", () => {
  test("follows the household being looked at", () => {
    const s = s0();
    expect(L.defaultOfferBucket(s, CALDER, ME)).toBe("open");
    // With everything open put aside, it opens on what I am part of.
    let aside = s;
    for (const o of L.openOffersFor(s, CALDER, ME)) aside = L.setOfferHidden(aside, o.id, ME, true);
    expect(L.openOffersFor(aside, CALDER, ME).length).toBe(0);
    expect(L.defaultOfferBucket(aside, CALDER, ME)).toBe("active");
    // Another household is worked out on its own, not from the last one.
    expect(L.defaultOfferBucket(aside, "h-bakery", ME)).toBe("open");
    expect(L.defaultOfferBucket({ ...aside, offers: aside.offers.filter((o) => o.householdId !== "h-bakery") }, "h-bakery", ME)).toBe("open");
  });
});

describe("a member's own marks on offers", () => {
  test("saving is a toggle that changes nothing about the offer", () => {
    const s = s0();
    const saved = L.toggleOfferSaved(s, "o-1", ME);
    expect(L.offerMarked(saved, "o-1", ME, "saved")).toBe(true);
    expect(L.offerMarked(saved, "o-1", "u-bea", "saved")).toBe(false);
    expect(saved.offers).toBe(s.offers);
    expect(L.offerMarked(L.toggleOfferSaved(saved, "o-1", ME), "o-1", ME, "saved")).toBe(false);
  });

  test("not now hides an open offer for me only, and it can be brought back", () => {
    const s = s0();
    const hidden = L.setOfferHidden(s, "o-1", ME, true);
    expect(L.openOffersFor(hidden, CALDER, ME).some((o) => o.id === "o-1")).toBe(false);
    expect(L.openOffersFor(hidden, CALDER, "u-bea").some((o) => o.id === "o-1")).toBe(true);
    expect(L.takeOffer(hidden, "o-1", "u-bea", NOW)).not.toBe(hidden);
    expect(L.openOffersFor(L.setOfferHidden(hidden, "o-1", ME, false), CALDER, ME).some((o) => o.id === "o-1")).toBe(true);
    expect(L.openOffersFor(L.showHiddenOffers(hidden, CALDER, ME), CALDER, ME).length).toBe(L.openOffersFor(s, CALDER, ME).length);
    // My own offer, or one already accepted, cannot be put aside.
    expect(L.setOfferHidden(s, "o-9", ME, true)).toBe(s);
    expect(L.setOfferHidden(s, "o-4", ME, true)).toBe(s);
  });

  test("data saved before marks existed gets an empty list", () => {
    const { offerMarks: _marks, ...old } = JSON.parse(JSON.stringify(s0()));
    const s = migrate({ ...old, v: 4 })!;
    expect(s.v).toBe(5);
    expect(s.offerMarks).toEqual([]);
    expect(s.offers.length).toBe(old.offers.length);
  });
});
