import { describe, expect, test } from "bun:test";

import { repeatLabel } from "./format";
import { commitmentHistory, offerHistory, originalAssignment, taskHistory } from "./history";
import * as L from "./logic";
import { CALDER, ME, seed } from "./fixture";
import type { State } from "./types";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();
const TODAY = L.dayKey(NOW);
const TOMAS = "u-tomas";
const BEA = "u-bea";
const KOFI = "u-kofi";
const s0 = () => seed(NOW);
const name = (id: string | undefined) => (id === ME ? "You" : (id ?? "?"));
const ascending = (ats: (number | undefined)[]) => ats.every((at, i) => i === 0 || (ats[i - 1] ?? Infinity) <= (at ?? Infinity));
const fromTemplate = (s: State, id: string) => s.tasks.filter((t) => t.templateId === id);

describe("a task's history shows every handover and change of day", () => {
  test("each request and each answer is listed in order, and the first arrangement stays readable", () => {
    const start = s0();
    const before = start.tasks.find((t) => t.id === "t-fridge")!;
    let s = L.requestHandover(start, "t-fridge", ME, TOMAS, NOW);
    expect(taskHistory(s, "t-fridge", name).map((e) => e.title)).toEqual(["You asked u-tomas to take it over", "Waiting for u-tomas to answer"]);
    expect(s.tasks.find((t) => t.id === "t-fridge")!.assigneeId).toBe(ME);

    s = L.answerHandover(s, "t-fridge", TOMAS, false, NOW + 1);
    s = L.moveTask(s, "t-fridge", ME, L.shiftDay(before.day, 2), NOW + 2);
    s = L.requestHandover(s, "t-fridge", ME, BEA, NOW + 3);
    s = L.answerHandover(s, "t-fridge", BEA, true, NOW + 4);
    s = L.toggleTask(s, "t-fridge", BEA, NOW + 5);

    const h = taskHistory(s, "t-fridge", name);
    expect(h.map((e) => e.title)).toEqual([
      "You asked u-tomas to take it over",
      "u-tomas declined",
      expect.stringMatching(/^You moved it to /),
      "You asked u-bea to take it over",
      "u-bea accepted",
      "u-bea finished it",
    ]);
    expect(h.map((e) => e.at)).toEqual([NOW, NOW + 1, NOW + 2, NOW + 3, NOW + 4, NOW + 5]);
    expect(h[4].detail).toContain("from you to u-bea");
    // The latest change did not replace the earlier ones, and who had it first is still on the record.
    expect(L.taskTrail(s, "t-fridge").map((c) => [c.kind, c.decision, c.responderId])).toEqual([["handover", "declined", TOMAS], ["move", "accepted", ME], ["handover", "accepted", BEA]]);
    expect(originalAssignment(s, s.tasks.find((t) => t.id === "t-fridge")!)).toEqual({ assigneeId: ME, day: before.day });
  });

  test("a task nobody has changed has an empty history and is its own first arrangement", () => {
    const s = s0();
    const t = s.tasks.find((x) => x.id === "t-fridge")!;
    expect(taskHistory(s, t.id, name)).toEqual([]);
    expect(originalAssignment(s, t)).toEqual({ assigneeId: t.assigneeId, day: t.day });
  });
});

describe("a promise's history shows every event", () => {
  test("a refused new day, the disagreement and its settlement by both are all listed", () => {
    let s = L.requestCommitmentChange(s0(), "c-2", ME, L.shiftDay(TODAY, 5), NOW);
    s = L.answerCommitmentChange(s, "c-2", TOMAS, false, NOW + 1);
    s = L.settleCommitmentDispute(s, "c-2", ME, "open", NOW + 2);
    const half = commitmentHistory(s.commitments.find((c) => c.id === "c-2")!, name);
    expect(half[half.length - 1].title).toBe("You suggested recording it as still open");
    s = L.settleCommitmentDispute(s, "c-2", TOMAS, "open", NOW + 3);
    const h = commitmentHistory(s.commitments.find((c) => c.id === "c-2")!, name);
    expect(h.map((e) => e.title)).toEqual([
      expect.stringMatching(/^You promised this for /),
      expect.stringMatching(/^You asked to move it to /),
      expect.stringMatching(/^u-tomas didn't agree to /),
      "u-tomas disagreed with how it stood",
      "You suggested recording it as still open",
      "u-tomas agreed. Settled by both as still open",
    ]);
    expect(ascending(h.map((e) => e.at))).toBe(true);
  });

  test("a passed day is overdue, never an entry and never missed", () => {
    const s = s0();
    const p = s.commitments.find((c) => c.id === "c-3")!;
    expect(L.commitmentState(p, TODAY)).toBe("overdue");
    expect(L.commitmentState(p, L.shiftDay(TODAY, 40))).toBe("overdue");
    expect(p.missedAt).toBeUndefined();
    expect(commitmentHistory(p, name).some((e) => /didn't happen|missed/i.test(e.title))).toBe(false);
    const missed = L.setCommitmentMissed(s, "c-3", TOMAS, true, NOW);
    expect(commitmentHistory(missed.commitments.find((c) => c.id === "c-3")!, name).pop()?.title).toBe("u-tomas recorded that it didn't happen");
  });

  test("a recorded outcome always appears, even on promises saved before events were kept", () => {
    for (const c of s0().commitments) {
      const titles = commitmentHistory(c, name).map((e) => e.title).join("|");
      if (c.keptAt) expect(titles).toMatch(/kept/);
      if (c.missedAt) expect(titles).toMatch(/didn't happen|not having happened/);
    }
  });
});

describe("an offer's history keeps every request and answer", () => {
  test("requests to change the terms show what was asked for, in order", () => {
    const s = s0();
    const o = s.offers.find((x) => x.id === "o-10")!;
    const h = offerHistory(o, name);
    expect(ascending(h.map((e) => e.at))).toBe(true);
    const ask = h.find((e) => e.title === "u-kofi asked to change the terms")!;
    expect(ask.detail).toContain("In return:");
    const refused = L.answerRenegotiation(s, "o-10", ME, false, NOW);
    const after = offerHistory(refused.offers.find((x) => x.id === "o-10")!, name);
    expect(after.length).toBe(h.length + 1);
    expect(after[after.length - 1].title).toBe("You didn't agree to the change");
  });
});

describe("repeating every few days", () => {
  const every3 = { householdId: CALDER, title: "Water the herbs", assigneeId: ME, repeat: { kind: "interval" as const, every: 3, unit: "day" as const }, startDay: TODAY };
  const made = (s: State, before: State) => s.templates.find((t) => !before.templates.some((b) => b.id === t.id))!;

  test("one task on every third day from the start day, and none in between", () => {
    const before = s0();
    const s = L.addTemplate(before, ME, every3, NOW);
    const days = fromTemplate(s, made(s, before).id).map((t) => t.day).sort();
    expect(days).toEqual([0, 3, 6, 9, 12].map((n) => L.shiftDay(TODAY, n)));
  });

  test("reopening the app or a new day never makes a duplicate, even after a task was moved", () => {
    const before = s0();
    let s = L.addTemplate(before, ME, every3, NOW);
    const id = made(s, before).id;
    expect(L.materialise(s, TODAY)).toBe(s);
    s = L.moveTask(s, `t-${id}-${L.shiftDay(TODAY, 3)}`, ME, L.shiftDay(TODAY, 4), NOW);
    for (let d = 0; d <= 9; d++) s = L.materialise(L.materialise(s, L.shiftDay(TODAY, d)), L.shiftDay(TODAY, d));
    const tasks = fromTemplate(s, id);
    expect(tasks.map((t) => t.scheduledDay).sort()).toEqual([0, 3, 6, 9, 12, 15, 18, 21].map((n) => L.shiftDay(TODAY, n)));
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    expect(tasks.every((t) => t.id === `t-${id}-${t.scheduledDay}`)).toBe(true);
  });

  test("an interval must be a whole number of at least one", () => {
    const s = s0();
    for (const every of [0, -2, 1.5, Number.NaN, 53]) {
      expect(L.validRepeat({ kind: "interval", every, unit: "day" })).toBe(false);
      expect(L.addTemplate(s, ME, { ...every3, repeat: { kind: "interval", every, unit: "day" } }, NOW)).toBe(s);
    }
    expect(L.validRepeat({ kind: "interval", every: 1, unit: "day" })).toBe(true);
  });

  test("proposed to someone else it makes nothing until they agree; ending it keeps what was done", () => {
    const before = s0();
    let s = L.addTemplate(before, ME, { ...every3, assigneeId: KOFI }, NOW);
    const id = made(s, before).id;
    expect(fromTemplate(L.materialise(s, L.shiftDay(TODAY, 1)), id)).toEqual([]);
    s = L.answerTemplate(s, id, KOFI, true, NOW);
    const days = fromTemplate(s, id).map((t) => t.day).sort();
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((d, i) => d >= TODAY && (i === 0 || L.daysBetween(days[i - 1], d) === 3))).toBe(true);
    s = L.toggleTask(s, `t-${id}-${days[0]}`, KOFI, NOW);
    s = L.endTemplate(s, id, KOFI, NOW);
    expect(fromTemplate(s, id).some((t) => t.day === days[0] && t.doneAt)).toBe(true);
    const later = L.materialise(s, L.shiftDay(TODAY, 30));
    expect(fromTemplate(later, id).length).toBe(fromTemplate(s, id).length);
  });

  test("the label says exactly what is scheduled", () => {
    expect(repeatLabel({ kind: "interval", every: 3, unit: "day" }, TODAY)).toBe("Every 3 days");
    expect(repeatLabel({ kind: "interval", every: 1, unit: "day" }, TODAY)).toBe("Every day");
    expect(repeatLabel({ kind: "interval", every: 2, unit: "week" }, TODAY)).toBe("Every 2 weeks, Fridays");
  });
});

describe("a vote on a proposal is final", () => {
  test("once given it cannot be changed, repeated or taken back", () => {
    const s = L.voteProposal(s0(), "p-5", ME, true, NOW);
    const mine = () => s.proposals.find((p) => p.id === "p-5")!.votes.filter((v) => v.userId === ME);
    expect(mine()).toEqual([{ userId: ME, approve: true, at: NOW }]);
    expect(L.voteProposal(s, "p-5", ME, false, NOW + 1)).toBe(s);
    expect(L.voteProposal(s, "p-5", ME, true, NOW + 1)).toBe(s);
    expect(L.withdrawProposal(s, "p-5", ME, NOW + 1)).toBe(s);
  });

  test("the proposer can still withdraw their own open proposal, and the answers given stay on it", () => {
    const start = s0();
    const votes = start.proposals.find((p) => p.id === "p-6")!.votes;
    const s = L.withdrawProposal(start, "p-6", ME, NOW);
    expect(s.proposals.find((p) => p.id === "p-6")).toMatchObject({ status: "withdrawn", votes });
    expect(L.voteProposal(s, "p-6", KOFI, true, NOW + 1)).toBe(s);
  });
});

describe("history cannot be erased", () => {
  test("no rule clears a household's activity", () => {
    expect(Object.keys(L).filter((k) => /clear|erase|wipe|reset/i.test(k))).toEqual([]);
  });
});
