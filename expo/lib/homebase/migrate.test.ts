import { describe, expect, test } from "bun:test";

import * as L from "./logic";
import { migrate } from "./migrate";
import { seed } from "./fixture";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();
const DAY = "2026-12-25";

// What the first version of the app saved: no templates, proposals, availability, statuses or histories.
const v1 = () => ({
  v: 1,
  meId: "u-a",
  activeHouseholdId: "h-1",
  users: [
    { id: "u-a", name: "Asha Rao", initials: "AR", color: "#000", about: "", since: 1 },
    { id: "u-b", name: "Bea Lund", initials: "BL", color: "#000", about: "", since: 1 },
  ],
  households: [
    { id: "h-1", name: "Calder Street", number: "14", inviteCode: "CALDER-14", createdAt: 1 },
    { id: "h-2", name: "Fenwick Road", number: "3", inviteCode: "FEN-3", createdAt: 1 },
  ],
  memberships: [
    { id: "m-1", userId: "u-a", householdId: "h-1", role: "admin", joinedAt: 1 },
    { id: "m-2", userId: "u-b", householdId: "h-1", role: "member", joinedAt: 2 },
    { id: "m-3", userId: "u-a", householdId: "h-2", role: "member", joinedAt: 1, leftAt: 5 },
  ],
  tasks: [
    { id: "t-1", householdId: "h-1", title: "Bins out", symbol: "trash", assigneeId: "u-a", day: DAY },
    { id: "t-2", householdId: "h-1", title: "Hoover", symbol: "sparkles", assigneeId: "u-b", day: "2026-12-20", doneAt: 900, appreciatedBy: ["u-a"] },
  ],
  offers: [
    { id: "o-1", householdId: "h-1", fromId: "u-b", title: "Wait in for the plumber", reward: "Dinner", createdAt: 100 },
    { id: "o-2", householdId: "h-1", fromId: "u-a", title: "Take my bins", reward: "A coffee", createdAt: 200, takenBy: "u-b", doneAt: 300, deliveredAt: 400, receivedAt: 500 },
  ],
  commitments: [
    { id: "c-1", householdId: "h-1", userId: "u-a", text: "Call the landlord", due: "2026-12-20", createdAt: 50 },
    { id: "c-2", householdId: "h-1", userId: "u-b", text: "Pay the broadband", due: "2026-12-10", createdAt: 50, keptAt: 700 },
  ],
  thanks: [{ id: "th-1", householdId: "h-1", fromId: "u-a", toId: "u-b", message: "For the hoovering", at: 950 }],
  agreements: [{ householdId: "h-1", version: 2, updatedAt: 60, clauses: [{ id: "cl-1", title: "Quiet hours", body: "Ten to seven." }], signatures: [{ userId: "u-a", version: 2, at: 61 }] }],
});

describe("data saved by an earlier version", () => {
  test("the first version's data is all kept, with stated defaults for what is new", () => {
    const old = v1();
    const s = migrate(JSON.parse(JSON.stringify(old)))!;
    expect(s.v).toBe(5);
    expect(s.users).toEqual(old.users);
    expect(s.households).toEqual(old.households);
    expect(s.memberships).toEqual(old.memberships);
    expect(s.thanks).toEqual(old.thanks);
    expect(s.activeHouseholdId).toBe("h-1");
    // Contributions: every task, with what was done and who appreciated it.
    expect(s.tasks.map((t) => t.id)).toEqual(["t-1", "t-2"]);
    expect(s.tasks[1]).toMatchObject({ ...old.tasks[1], status: "agreed", proposedBy: "u-b" });
    expect(L.taskState(s.tasks[1], DAY)).toBe("done");
    // Offers keep where they stood.
    expect(s.offers.map((o) => L.offerState(o))).toEqual(["open", "settled"]);
    expect(s.offers[1]).toMatchObject({ ...old.offers[1], takenAt: 200, acceptedTerms: { title: "Take my bins", reward: "A coffee" }, negotiations: [], disputes: [] });
    // Promises: a kept one stays kept, a past one is overdue, and none becomes missed.
    expect(s.commitments.map((c) => L.commitmentState(c, DAY))).toEqual(["overdue", "kept"]);
    expect(s.commitments.every((c) => c.missedAt === undefined)).toBe(true);
    expect(s.commitments[1].events).toEqual([{ at: 700, byId: "u-b", kind: "kept" }]);
    // The agreement: same version, clauses and approvals; its history starts here.
    expect(s.agreements[0]).toMatchObject({ ...old.agreements[0], history: [] });
    expect([s.templates, s.proposals, s.taskChanges]).toEqual([[], [], []]);
  });

  test("migrated data works with today's rules", () => {
    let s = migrate(v1())!;
    expect(L.materialise(s, DAY)).toBe(s);
    s = L.toggleTask(s, "t-1", "u-a", NOW);
    expect(s.tasks[0].doneAt).toBe(NOW);
    s = L.takeOffer(s, "o-1", "u-a", NOW);
    s = L.requestRenegotiation(s, "o-1", "u-a", { title: "Wait in for the plumber", reward: "Dinner and pudding" }, NOW);
    expect(L.offerState(s.offers[0])).toBe("renegotiating");
    s = L.requestCommitmentChange(s, "c-1", "u-a", "2026-12-30", NOW);
    expect(L.commitmentState(s.commitments[0], DAY)).toBe("renegotiation");
    s = L.proposeClause(s, "h-1", "u-b", { title: "Bikes", body: "In the shed." }, NOW);
    expect(s.proposals.length).toBe(1);
  });

  test("the second version's single pending fields become the first entries of their histories", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const hall = base.tasks.find((t: { id: string }) => t.id === base.taskChanges[0].taskId);
    const v2 = {
      ...base,
      v: 2,
      taskChanges: undefined,
      tasks: base.tasks.map((t: Record<string, unknown>) => ({ ...t, scheduledDay: undefined, handover: t.id === hall.id ? { toId: "u-asha", at: 77 } : undefined })),
      offers: base.offers.map((o: Record<string, unknown>) => {
        const { negotiations: _n, disputes: _d, acceptedTerms: _a, ...rest } = o;
        if (o.id === "o-10") return { ...rest, renegotiation: { byId: "u-kofi", at: 88, title: o.title, reward: o.reward, deadline: "2027-01-02" } };
        if (o.id === "o-11") return { ...rest, disputedAt: o.receiptRefusedAt, resolvedBy: ["u-bea"] };
        return rest;
      }),
      commitments: base.commitments.map((c: Record<string, unknown>) => ({ ...c, events: undefined })),
    };
    const s = migrate(JSON.parse(JSON.stringify(v2)))!;
    expect(s.v).toBe(5);
    for (const key of ["users", "households", "memberships", "templates", "thanks", "agreements", "proposals"] as const) expect(s[key]).toEqual(base[key]);
    expect(s.tasks.length).toBe(base.tasks.length);
    expect(s.tasks.filter((t) => t.doneAt).length).toBe(base.tasks.filter((t: { doneAt?: number }) => t.doneAt).length);
    // The handover that was waiting is still waiting, and still the assignee's until answered.
    expect(L.pendingHandover(s, hall.id)).toMatchObject({ toAssigneeId: "u-asha", fromAssigneeId: hall.assigneeId, requestedAt: 77 });
    expect(s.tasks.find((t) => t.id === hall.id)!.assigneeId).toBe(hall.assigneeId);
    // Template tasks know their scheduled day again, so nothing is made twice.
    expect(s.tasks.filter((t) => t.templateId).every((t) => t.scheduledDay)).toBe(true);
    const day = L.dayKey(NOW);
    expect(L.materialise(s, day)).toBe(s);
    // Offers stand where they stood.
    expect(s.offers.map((o) => L.offerState(o))).toEqual(base.offers.map((o: never) => L.offerState(o)));
    const sofa = s.offers.find((o) => o.id === "o-10")!;
    expect(L.pendingNegotiation(sofa)).toMatchObject({ byId: "u-kofi", at: 88, terms: { deadline: "2027-01-02" } });
    const plants = s.offers.find((o) => o.id === "o-11")!;
    expect(L.openDispute(plants)).toMatchObject({ reason: "notReceived", openedBy: "u-tomas", responses: [{ userId: "u-bea", outcome: "received" }] });
    // Promises stand where they stood.
    expect(s.commitments.map((c) => L.commitmentState(c, day))).toEqual(base.commitments.map((c: never) => L.commitmentState(c, day)));
    expect(s.commitments.every((c) => Array.isArray(c.events))).toBe(true);
  });

  test("the third version's 'it's sorted' statements become named outcomes", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const v3 = { ...base, v: 3, offers: base.offers.map((o: { disputes: { responses: Record<string, unknown>[] }[] }) => ({ ...o, disputes: o.disputes.map((d) => ({ ...d, responses: d.responses.map(({ outcome: _o, ...r }) => r) })) })) };
    const s = migrate(JSON.parse(JSON.stringify(v3)))!;
    expect(s.v).toBe(5);
    expect(s).toEqual({ ...base, v: 5 });
    expect(L.openDispute(s.offers.find((o) => o.id === "o-11")!)!.responses).toEqual([{ userId: "u-bea", at: expect.any(Number), outcome: "received" }]);
  });

  test("current data passes through unchanged", () => {
    const s = seed(NOW);
    expect(migrate(s)).toBe(s);
  });

  test("data that cannot be read safely is refused, never guessed at", () => {
    const bad: unknown[] = [
      null,
      "text",
      [],
      {},
      { ...v1(), v: 9 },
      { ...v1(), tasks: "none" },
      { ...v1(), tasks: [{ id: "t-1" }] },
      { ...v1(), meId: "u-nobody" },
      { ...v1(), offers: undefined },
      { ...v1(), memberships: [null] },
      { ...v1(), agreements: [{ householdId: "h-1" }] },
      { ...seed(NOW), taskChanges: {} },
    ];
    for (const raw of bad) expect(migrate(raw)).toBeNull();
  });
});
