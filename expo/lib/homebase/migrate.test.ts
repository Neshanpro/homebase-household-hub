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
    expect(s.v).toBe(7);
    expect(s.users).toEqual(old.users);
    // A household is known by its name alone: the door number kept apart before is folded into it, nothing else changes.
    expect(s.households).toEqual([
      { id: "h-1", name: "14 Calder Street", inviteCode: "CALDER-14", createdAt: 1 },
      { id: "h-2", name: "3 Fenwick Road", inviteCode: "FEN-3", createdAt: 1 },
    ]);
    // Everything saved before accounts existed came from the examples.
    expect(s.workspace).toBe("demo");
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
    expect(s.v).toBe(7);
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
    expect(s.v).toBe(7);
    expect(s).toEqual({ ...base, v: 7 });
    expect(L.openDispute(s.offers.find((o) => o.id === "o-11")!)!.responses).toEqual([{ userId: "u-bea", at: expect.any(Number), outcome: "received" }]);
  });

  test("current data passes through unchanged", () => {
    const s = seed(NOW);
    expect(migrate(s)).toBe(s);
  });

  test("the fourth version's data gains an empty list of offer marks and loses nothing", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const { offerMarks: _m, workspace: _w, ...rest } = base;
    const s = migrate({ ...rest, v: 4 })!;
    expect(s).toEqual({ ...base, v: 7, offerMarks: [], workspace: "demo" });
  });

  test("the fifth version's data keeps its offer marks, folds the door number into the name and becomes the demo", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const { workspace: _w, ...rest } = base;
    const marks = [{ offerId: base.offers[0].id, userId: base.meId, kind: "saved" }];
    const v5 = { ...rest, v: 5, offerMarks: marks, households: base.households.map((h: { id: string; name: string }, i: number) => (i === 0 ? { ...h, name: "Calder Street", number: "14" } : h)) };
    const s = migrate(JSON.parse(JSON.stringify(v5)))!;
    expect(s.v).toBe(7);
    expect(s.workspace).toBe("demo");
    expect(s.offerMarks).toEqual(marks);
    expect(s.households[0]).toEqual({ ...base.households[0], name: "14 Calder Street" });
    expect("number" in s.households[0]).toBe(false);
    for (const key of ["memberships", "templates", "tasks", "taskChanges", "offers", "commitments", "thanks", "agreements", "proposals"] as const) expect(s[key]).toEqual(base[key]);
  });

  test("the sixth version's data keeps what it says it is", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    expect(migrate({ ...base, v: 6 })).toEqual(base);
    expect(migrate({ ...base, v: 6, workspace: "account" })!.workspace).toBe("account");
    // From version 6 on the data must say what it is: without that it is damaged, not old.
    expect(migrate({ ...base, v: 6, workspace: undefined })).toBeNull();
  });

  test("the example person's old name becomes the made-up one, and a name someone typed is left alone", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const named = (name: string, about = "") => ({ ...base, v: 5, workspace: undefined, users: [{ id: "u-asha", name, initials: "N", color: "#000", about, since: 1 }, ...base.users.filter((u: { id: string }) => u.id !== "u-asha")] });
    const renamed = migrate(named("Neshan"))!.users.find((u) => u.id === "u-asha")!;
    expect(renamed).toMatchObject({ id: "u-asha", name: "Rowan Ellis", initials: "RE" });
    expect(migrate(named("Neshan P"))!.users.find((u) => u.id === "u-asha")!.name).toBe("Neshan P");
    expect(migrate(named("Sam"))!.users.find((u) => u.id === "u-asha")!.name).toBe("Sam");
  });

  test("a disagreement left open by someone who had already left is closed as unresolved, never as agreed", () => {
    const base = JSON.parse(JSON.stringify(seed(NOW)));
    const gone = base.memberships.find((m: { userId: string; householdId: string }) => m.userId === "u-kofi" && m.householdId === base.activeHouseholdId);
    const v5 = {
      ...base,
      v: 5,
      workspace: undefined,
      memberships: base.memberships.map((m: { id: string }) => (m.id === gone.id ? { ...m, leftAt: 5000 } : m)),
      commitments: [
        ...base.commitments,
        { id: "c-stuck", householdId: base.activeHouseholdId, userId: "u-kofi", text: "Fix the latch", due: "2026-12-01", createdAt: 10, keptAt: 20, disputedAt: 30, disputedBy: base.meId, events: [{ at: 20, byId: "u-kofi", kind: "kept" }, { at: 30, byId: base.meId, kind: "disputed" }] },
      ],
      offers: [
        ...base.offers,
        { id: "o-stuck", householdId: base.activeHouseholdId, fromId: "u-kofi", title: "Lift", createdAt: 10, takenBy: base.meId, takenAt: 11, doneAt: 12, deliveredAt: 13, receiptRefusedAt: 14, negotiations: [], disputes: [{ id: "d-1", openedBy: base.meId, openedAt: 14, reason: "notReceived", responses: [] }], closedAt: 5000, closedBecause: "departed" },
      ],
    };
    const s = migrate(JSON.parse(JSON.stringify(v5)))!;
    const c = s.commitments.find((x) => x.id === "c-stuck")!;
    expect(c).toMatchObject({ closedAt: 5000, closedBecause: "departed", keptAt: 20 });
    expect(c.missedAt).toBeUndefined();
    expect(c.events.at(-1)).toEqual({ at: 5000, byId: "u-kofi", kind: "closedUnresolved" });
    expect(c.events.some((e) => e.kind === "resolved")).toBe(false);
    const d = s.offers.find((x) => x.id === "o-stuck")!.disputes[0];
    expect(d).toMatchObject({ closedAt: 5000, closedBecause: "departed" });
    expect(d.resolvedAt).toBeUndefined();
    expect(d.outcome).toBeUndefined();
  });

  test("data in the current shape is checked too: a damaged save is refused, not half-shown", () => {
    const good = () => JSON.parse(JSON.stringify(seed(NOW)));
    expect(migrate(good())).not.toBeNull();
    const damaged: ((s: ReturnType<typeof good>) => void)[] = [
      (s) => (s.workspace = "other"),
      (s) => (s.activeHouseholdId = "h-nowhere"),
      (s) => (s.users[0].about = 5),
      (s) => (s.households[0].inviteCode = ""),
      (s) => (s.memberships[0].role = "owner"),
      (s) => (s.memberships[0].availability = "lots"),
      (s) => (s.templates[0].repeat = null),
      (s) => (s.tasks[0].status = "maybe"),
      (s) => (s.offers[0].negotiations = undefined),
      (s) => (s.offerMarks = [{ offerId: "o-1", userId: "u-asha", kind: "liked" }]),
      (s) => (s.commitments[0].events = [{ kind: "kept" }]),
      (s) => (s.thanks[0].message = null),
      (s) => (s.agreements[0].history = "none"),
      (s) => (s.proposals[0].votes = [{ userId: "u-bea" }]),
      (s) => delete s.offerMarks,
    ];
    for (const damage of damaged) {
      const s = good();
      damage(s);
      expect(migrate(s)).toBeNull();
    }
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
