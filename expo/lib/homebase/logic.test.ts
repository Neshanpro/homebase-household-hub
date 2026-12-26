import { describe, expect, test } from "bun:test";

import * as L from "./logic";
import { BAKERY, CALDER, FENWICK, ME, seed } from "./fixture";
import type { State } from "./types";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();
const TODAY = L.dayKey(NOW);
const TOMAS = "u-tomas"; // member
const BEA = "u-bea"; // admin, like Asha (ME)
const KOFI = "u-kofi"; // member
const PRIYA = "u-priya"; // not in Calder Street
const s0 = () => seed(NOW);
const offer = (s: State, id: string) => s.offers.find((o) => o.id === id)!;
const task = (s: State, id: string) => s.tasks.find((t) => t.id === id)!;
const promise = (s: State, id: string) => s.commitments.find((c) => c.id === id)!;
const agreement = (s: State, hid: string) => s.agreements.find((a) => a.householdId === hid)!;
const added = <T extends { id: string }>(before: T[], after: T[]) => after.filter((x) => !before.some((y) => y.id === x.id));
const fromTemplate = (s: State, id: string) => s.tasks.filter((t) => t.templateId === id);

describe("household data stays in its household", () => {
  test("nothing scoped to one household belongs to another", () => {
    const s = s0();
    for (const list of [s.tasks, s.templates, s.offers, s.commitments, s.thanks, s.proposals]) {
      expect(L.scoped(list, CALDER).length).toBeGreaterThan(0);
      expect(L.scoped(list, CALDER).every((x) => x.householdId === CALDER)).toBe(true);
      expect(L.scoped(list, BAKERY).some((x) => x.householdId === CALDER)).toBe(false);
    }
  });

  test("a contribution in one household does not show in another's history", () => {
    const s = s0();
    const before = L.contributionsOf(L.scoped(s.tasks, BAKERY), ME).length;
    const after = L.toggleTask(s, "t-fridge", ME, NOW);
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), ME).length).toBe(L.contributionsOf(L.scoped(s.tasks, CALDER), ME).length + 1);
    expect(L.contributionsOf(L.scoped(after.tasks, BAKERY), ME).length).toBe(before);
  });

  test("members of one household are not listed in another, and cannot act in it", () => {
    const s = s0();
    expect(L.membersOf(s, CALDER).map((m) => m.user.id)).toContain(KOFI);
    expect(L.membersOf(s, BAKERY).map((m) => m.user.id)).not.toContain(KOFI);
    expect(L.addTask(s, PRIYA, { householdId: CALDER, title: "Dust", assigneeId: PRIYA, day: TODAY })).toBe(s);
    expect(L.addTask(s, KOFI, { householdId: CALDER, title: "Dust", assigneeId: PRIYA, day: TODAY })).toBe(s);
    expect(L.addOffer(s, PRIYA, CALDER, { title: "Dust" }, NOW)).toBe(s);
    expect(L.proposeClause(s, CALDER, PRIYA, { title: "Pets", body: "None." }, NOW)).toBe(s);
    expect(L.voteProposal(s, "p-5", PRIYA, true, NOW)).toBe(s);
    expect(L.takeOffer(s, "o-1", PRIYA, NOW)).toBe(s);
  });

  test("a proposal approved in one household leaves the other's agreement alone", () => {
    const s = L.voteProposal(s0(), "p-b1", ME, true, NOW);
    expect(agreement(s, BAKERY).version).toBe(2);
    expect(agreement(s, CALDER)).toEqual(agreement(s0(), CALDER));
  });
});

describe("one account, many households over time", () => {
  test("leaving ends the membership but keeps the account and the household's history", () => {
    const s = s0();
    const done = L.contributionsOf(L.scoped(s.tasks, CALDER), ME).length;
    const left = L.leaveHousehold(s, CALDER, ME, NOW);
    expect(left.users.some((u) => u.id === ME)).toBe(true);
    expect(L.activeMembership(left, ME, CALDER)).toBeUndefined();
    expect(L.pastHouseholdsOf(left, ME).map((h) => h.household.id)).toContain(CALDER);
    expect(L.contributionsOf(L.scoped(left.tasks, CALDER), ME).length).toBe(done);
    expect(left.activeHouseholdId).toBe(BAKERY);
  });

  test("joining a past household again adds a new stay and keeps the old one", () => {
    const s = L.joinByCode(s0(), ME, "fenw 92l", NOW);
    const stays = s.memberships.filter((m) => m.userId === ME && m.householdId === FENWICK);
    expect(stays.length).toBe(2);
    expect(stays.filter((m) => m.leftAt).length).toBe(1);
    expect(s.activeHouseholdId).toBe(FENWICK);
  });

  test("a wrong code joins nothing", () => {
    const s = s0();
    expect(L.joinByCode(s, ME, "NOPE-000", NOW)).toBe(s);
  });

  test("switching shows only households you live in, and each keeps its own data", () => {
    const s = s0();
    const bakery = L.switchHousehold(s, BAKERY);
    expect(bakery.activeHouseholdId).toBe(BAKERY);
    expect(L.switchHousehold(bakery, CALDER).activeHouseholdId).toBe(CALDER);
    expect(L.switchHousehold(s, FENWICK)).toBe(s);
    expect(bakery.tasks).toBe(s.tasks);
  });
});

describe("household permissions", () => {
  test("a household always keeps an admin", () => {
    const s = s0();
    expect(L.setRole(s, BAKERY, PRIYA, PRIYA, "member")).toBe(s);
    const left = L.leaveHousehold(s, BAKERY, PRIYA, NOW);
    expect(L.roleOf(left, BAKERY, ME)).toBe("admin");
  });

  test("a household can have several admins", () => {
    const s = L.setRole(s0(), CALDER, ME, TOMAS, "admin");
    expect(L.membersOf(s, CALDER).filter((m) => m.membership.role === "admin").length).toBe(3);
  });

  test("only an admin changes roles, removes members or changes household settings", () => {
    const s = s0();
    expect(L.setRole(s, CALDER, TOMAS, KOFI, "admin")).toBe(s);
    expect(L.removeMember(s, CALDER, TOMAS, KOFI, NOW)).toBe(s);
    expect(L.renameHousehold(s, CALDER, TOMAS, "Elm Row", "3")).toBe(s);
    expect(L.newInviteCode(s, CALDER, TOMAS)).toBe(s);
    expect(L.activeMembership(L.removeMember(s, CALDER, ME, KOFI, NOW), KOFI, CALDER)).toBeUndefined();
  });

  test("an admin cannot change finished records, other people's tasks or an accepted offer", () => {
    const s = s0();
    const finished = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId === TOMAS && t.doneAt)!;
    expect(L.toggleTask(s, finished.id, BEA, NOW)).toBe(s);
    expect(L.withdrawTask(s, finished.id, BEA)).toBe(s);
    expect(L.moveTask(s, "t-fridge", BEA, L.shiftDay(TODAY, 1), NOW)).toBe(s);
    // o-10: Asha's offer, accepted by Kofi. Bea is an admin and no party to it.
    expect(L.completeOffer(s, "o-10", BEA, NOW)).toBe(s);
    expect(L.requestRenegotiation(s, "o-4", BEA, { title: "Something else" }, NOW)).toBe(s);
    expect(L.answerRenegotiation(s, "o-10", BEA, true, NOW)).toBe(s);
    expect(L.confirmDelivered(s, "o-4", BEA, NOW)).toBe(s);
    expect(L.setCommitmentKept(s, "c-3", BEA, true, NOW)).toBe(s);
    expect("clearActivity" in L).toBe(false);
  });

  test("removing a member keeps what they finished and drops only what was still ahead of them", () => {
    const s = s0();
    const done = L.contributionsOf(L.scoped(s.tasks, CALDER), KOFI).length;
    const after = L.removeMember(s, CALDER, ME, KOFI, NOW);
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), KOFI).length).toBe(done);
    expect(after.tasks.some((t) => t.householdId === CALDER && t.assigneeId === KOFI && !t.doneAt && t.day >= TODAY)).toBe(false);
    expect(after.templates.some((t) => t.assigneeId === KOFI && t.status === "agreed")).toBe(false);
  });

  test("the same rules hold for a home of two", () => {
    const s = s0();
    expect(L.membersOf(s, BAKERY).length).toBe(2);
    const offered = L.addOffer(s, ME, BAKERY, { title: "Take the bottles back", reward: "Your pick of film" }, NOW);
    const o = added(s.offers, offered.offers)[0];
    expect(L.offerState(offer(L.takeOffer(offered, o.id, PRIYA, NOW), o.id))).toBe("accepted");
  });
});

describe("responsibilities belong to every adult", () => {
  test("a member who is not an admin creates a responsibility of their own, agreed at once", () => {
    const s = s0();
    expect(L.roleOf(s, CALDER, KOFI)).toBe("member");
    const next = L.addTask(s, KOFI, { householdId: CALDER, title: " Fix the gate latch ", assigneeId: KOFI, day: TODAY });
    const t = added(s.tasks, next.tasks)[0];
    expect(t).toMatchObject({ title: "Fix the gate latch", status: "agreed", assigneeId: KOFI, proposedBy: KOFI });
    expect(task(L.toggleTask(next, t.id, KOFI, NOW), t.id).doneAt).toBe(NOW);
  });

  test("a responsibility for someone else is a suggestion until they accept it", () => {
    const s = s0();
    const next = L.addTask(s, KOFI, { householdId: CALDER, title: "Clear the gutter", assigneeId: BEA, day: TODAY });
    const t = added(s.tasks, next.tasks)[0];
    expect(t).toMatchObject({ status: "proposed", assigneeId: BEA, proposedBy: KOFI });
    // Not hers yet: it cannot be ticked, and nobody else can accept for her, admin or not.
    expect(L.toggleTask(next, t.id, BEA, NOW)).toBe(next);
    expect(L.answerTask(next, t.id, KOFI, true)).toBe(next);
    expect(L.answerTask(next, t.id, ME, true)).toBe(next);
    const accepted = L.answerTask(next, t.id, BEA, true);
    expect(task(accepted, t.id).status).toBe("agreed");
    expect(task(L.toggleTask(accepted, t.id, BEA, NOW), t.id).doneAt).toBe(NOW);
  });

  test("an admin's suggestion needs acceptance like anyone else's", () => {
    const s = s0();
    const next = L.addTask(s, ME, { householdId: CALDER, title: "Clear the gutter", assigneeId: TOMAS, day: TODAY });
    expect(added(s.tasks, next.tasks)[0].status).toBe("proposed");
  });

  test("a declined suggestion is nobody's until a member picks it up", () => {
    const s = L.answerTask(s0(), "t-meter", ME, false);
    expect(task(s, "t-meter").status).toBe("declined");
    expect(L.toggleTask(s, "t-meter", ME, NOW)).toBe(s);
    const claimed = L.claimTask(s, "t-meter", TOMAS);
    expect(task(claimed, "t-meter")).toMatchObject({ status: "agreed", assigneeId: TOMAS });
  });

  test("you cannot tick someone else's responsibility", () => {
    const s = s0();
    expect(L.toggleTask(s, "t-step", ME, NOW)).toBe(s);
  });

  test("handing over your own responsibility needs the other person's acceptance", () => {
    const s = s0();
    const asked = L.requestHandover(s, "t-fridge", ME, TOMAS, NOW);
    // Until Tomás answers it is still mine, and I can still do it.
    expect(task(asked, "t-fridge").assigneeId).toBe(ME);
    expect(L.pendingHandover(asked, "t-fridge")).toMatchObject({ requesterId: ME, fromAssigneeId: ME, toAssigneeId: TOMAS, fromDay: TODAY, toDay: TODAY, requestedAt: NOW });
    expect(L.requestHandover(asked, "t-fridge", ME, BEA, NOW)).toBe(asked);
    expect(L.answerHandover(asked, "t-fridge", BEA, true, NOW)).toBe(asked);
    const declined = L.answerHandover(asked, "t-fridge", TOMAS, false, NOW + 1);
    expect(task(declined, "t-fridge").assigneeId).toBe(ME);
    expect(L.pendingHandover(declined, "t-fridge")).toBeUndefined();
    const accepted = L.answerHandover(asked, "t-fridge", TOMAS, true, NOW + 1);
    expect(task(accepted, "t-fridge").assigneeId).toBe(TOMAS);
    // Nobody hands over a task that is not theirs.
    expect(L.requestHandover(s, "t-step", ME, TOMAS, NOW)).toBe(s);
  });

  test("every handover request and its answer stays on the record", () => {
    const s = s0();
    const n = s.taskChanges.length;
    let x = L.requestHandover(s, "t-fridge", ME, TOMAS, NOW);
    x = L.answerHandover(x, "t-fridge", TOMAS, false, NOW + 1);
    x = L.requestHandover(x, "t-fridge", ME, BEA, NOW + 2);
    x = L.cancelHandover(x, "t-fridge", ME, NOW + 3);
    x = L.requestHandover(x, "t-fridge", ME, KOFI, NOW + 4);
    x = L.answerHandover(x, "t-fridge", KOFI, true, NOW + 5);
    const trail = L.taskTrail(x, "t-fridge");
    expect(x.taskChanges.length).toBe(n + 3);
    expect(trail.map((c) => [c.toAssigneeId, c.decision, c.responderId, c.decidedAt])).toEqual([
      [TOMAS, "declined", TOMAS, NOW + 1],
      [BEA, "withdrawn", ME, NOW + 3],
      [KOFI, "accepted", KOFI, NOW + 5],
    ]);
    // Who it was first assigned to can still be read once it has changed hands.
    expect(trail.every((c) => c.fromAssigneeId === ME && c.requesterId === ME)).toBe(true);
    expect(task(x, "t-fridge").assigneeId).toBe(KOFI);
    expect(new Set(x.taskChanges.map((c) => c.id)).size).toBe(x.taskChanges.length);
    // An answered request cannot be answered again.
    expect(L.answerHandover(x, "t-fridge", KOFI, false, NOW + 6)).toBe(x);
  });

  test("doing the task yourself closes the handover you asked for, without erasing it", () => {
    const asked = L.requestHandover(s0(), "t-fridge", ME, TOMAS, NOW);
    const done = L.toggleTask(asked, "t-fridge", ME, NOW + 1);
    expect(task(done, "t-fridge")).toMatchObject({ assigneeId: ME, doneAt: NOW + 1 });
    expect(L.taskTrail(done, "t-fridge").at(-1)).toMatchObject({ decision: "withdrawn", decidedAt: NOW + 1 });
    expect(L.answerHandover(done, "t-fridge", TOMAS, true, NOW + 2)).toBe(done);
  });

  test("you can move your own unfinished responsibility, not anyone else's", () => {
    const s = s0();
    const tomorrow = L.shiftDay(TODAY, 1);
    const moved = L.moveTask(s, "t-fridge", ME, tomorrow, NOW);
    expect(task(moved, "t-fridge").day).toBe(tomorrow);
    expect(L.taskTrail(moved, "t-fridge").at(-1)).toMatchObject({ kind: "move", requesterId: ME, fromDay: TODAY, toDay: tomorrow, fromAssigneeId: ME, toAssigneeId: ME, decision: "accepted", requestedAt: NOW });
    expect(L.moveTask(s, "t-step", ME, tomorrow, NOW)).toBe(s);
    expect(L.moveTask(s, "t-fridge", ME, TODAY, NOW)).toBe(s);
  });

  test("a finished task cannot be moved, so what was done on a day is never rewritten", () => {
    const s = s0();
    const tomorrow = L.shiftDay(TODAY, 1);
    expect(L.moveTask(s, "t-kettle", ME, tomorrow, NOW)).toBe(s);
    const done = L.toggleTask(s, "t-fridge", ME, NOW);
    expect(L.moveTask(done, "t-fridge", ME, tomorrow, NOW)).toBe(done);
    expect(L.requestHandover(done, "t-fridge", ME, TOMAS, NOW)).toBe(done);
  });

  test("fulfilling one adds it to the member's contribution record", () => {
    const s = s0();
    const before = L.contributionsOf(L.scoped(s.tasks, CALDER), ME).length;
    const after = L.toggleTask(s, "t-fridge", ME, NOW);
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), ME)[0].id).toBe("t-fridge");
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), ME).length).toBe(before + 1);
  });

  test("other members can appreciate a finished contribution, the person who did it cannot", () => {
    const s = s0();
    expect(L.toggleAppreciation(s, "t-kettle", ME)).toBe(s);
    expect(L.toggleAppreciation(s, "t-step", ME)).toBe(s);
    const liked = L.toggleAppreciation(s, "t-glass", ME);
    expect(task(liked, "t-glass").appreciatedBy).toEqual([ME]);
    expect(task(L.toggleAppreciation(liked, "t-glass", ME), "t-glass").appreciatedBy).toEqual([]);
  });

  test("a thank-you is recorded for the person thanked, and you cannot thank yourself", () => {
    const s = s0();
    expect(L.addThanks(s, ME, ME, CALDER, "Well done me", NOW)).toBe(s);
    const next = L.addThanks(s, KOFI, BEA, CALDER, "For the lift", NOW);
    expect(added(s.thanks, next.thanks)[0]).toMatchObject({ fromId: KOFI, toId: BEA, householdId: CALDER });
  });
});

describe("repeating responsibilities", () => {
  const mine = (s: State, title: string) => s.templates.find((t) => t.title === title)!;

  test("each rhythm falls on the right days", () => {
    const start = "2026-12-21"; // a Monday
    const on = (repeat: Parameters<typeof L.occursOn>[0]["repeat"], day: string) => L.occursOn({ repeat, startDay: start }, day);
    expect(on({ kind: "daily" }, "2026-12-24")).toBe(true);
    expect(on({ kind: "daily" }, "2026-12-20")).toBe(false);
    expect(on({ kind: "weekly" }, "2026-12-28")).toBe(true);
    expect(on({ kind: "weekly" }, "2026-12-29")).toBe(false);
    expect(on({ kind: "weekdays", weekdays: [2, 5] }, "2026-12-22")).toBe(true);
    expect(on({ kind: "weekdays", weekdays: [2, 5] }, "2026-12-23")).toBe(false);
    expect(on({ kind: "interval", every: 2, unit: "week" }, "2026-12-28")).toBe(false);
    expect(on({ kind: "interval", every: 2, unit: "week" }, "2027-01-04")).toBe(true);
    expect(on({ kind: "interval", every: 3, unit: "day" }, "2026-12-24")).toBe(true);
    expect(on({ kind: "interval", every: 3, unit: "day" }, "2026-12-25")).toBe(false);
    expect(L.occursOn({ repeat: { kind: "daily" }, startDay: start, endDay: "2026-12-23" }, "2026-12-24")).toBe(false);
  });

  test("a member proposes a repeating responsibility for themselves and it is scheduled", () => {
    const s = s0();
    const next = L.addTemplate(s, KOFI, { householdId: CALDER, title: "Mop the kitchen floor", assigneeId: KOFI, repeat: { kind: "weekdays", weekdays: [1, 3] }, startDay: TODAY }, NOW);
    const tpl = mine(next, "Mop the kitchen floor");
    expect(tpl.status).toBe("agreed");
    const made = fromTemplate(next, tpl.id);
    // Friday 25 December plus thirteen days holds two Mondays and two Wednesdays.
    expect(made.map((t) => t.day)).toEqual(["2026-12-28", "2026-12-30", "2027-01-04", "2027-01-06"]);
    expect(made.every((t) => t.assigneeId === KOFI && t.status === "agreed")).toBe(true);
  });

  test("a repeating responsibility for someone else schedules nothing until they agree", () => {
    const s = s0();
    const next = L.addTemplate(s, KOFI, { householdId: CALDER, title: "Lock up at night", assigneeId: BEA, repeat: { kind: "daily" }, startDay: TODAY }, NOW);
    const tpl = mine(next, "Lock up at night");
    expect(tpl.status).toBe("proposed");
    expect(fromTemplate(next, tpl.id).length).toBe(0);
    expect(L.materialise(next, TODAY)).toBe(next);
    expect(fromTemplate(L.materialise(next, L.shiftDay(TODAY, 3)), tpl.id).length).toBe(0);
    // Only Bea can agree, whoever else is an admin.
    expect(L.answerTemplate(next, tpl.id, KOFI, true, NOW)).toBe(next);
    expect(L.answerTemplate(next, tpl.id, ME, true, NOW)).toBe(next);
    const agreed = L.answerTemplate(next, tpl.id, BEA, true, NOW);
    expect(fromTemplate(agreed, tpl.id).length).toBe(L.HORIZON + 1);
    const declined = L.answerTemplate(next, tpl.id, BEA, false, NOW);
    expect(mine(declined, "Lock up at night").status).toBe("declined");
    expect(fromTemplate(L.materialise(declined, TODAY), tpl.id).length).toBe(0);
  });

  test("agreed late, nothing is scheduled for the days that passed while it was a proposal", () => {
    const s = s0();
    const next = L.addTemplate(s, KOFI, { householdId: CALDER, title: "Lock up at night", assigneeId: BEA, repeat: { kind: "daily" }, startDay: L.shiftDay(TODAY, -10) }, NOW);
    const agreed = L.answerTemplate(next, mine(next, "Lock up at night").id, BEA, true, NOW);
    expect(fromTemplate(agreed, mine(next, "Lock up at night").id).every((t) => t.day >= TODAY)).toBe(true);
  });

  test("reopening the app or a new day never makes a duplicate", () => {
    const s = s0();
    // Same day again: nothing changes at all.
    expect(L.materialise(s, TODAY)).toBe(s);
    // Saved and loaded again, as when the app is reopened.
    const reopened = JSON.parse(JSON.stringify(s)) as State;
    expect(L.materialise(reopened, TODAY)).toBe(reopened);
    // A new day adds the one new day and nothing else; running it twice adds nothing more.
    const tomorrow = L.shiftDay(TODAY, 1);
    const next = L.materialise(s, tomorrow);
    const fresh = added(s.tasks, next.tasks);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((t) => t.day === L.shiftDay(tomorrow, L.HORIZON))).toBe(true);
    expect(L.materialise(next, tomorrow)).toBe(next);
    // Several days later, and back again to an earlier day.
    const later = L.materialise(L.materialise(next, L.shiftDay(TODAY, 9)), L.shiftDay(TODAY, 4));
    const pairs = later.tasks.filter((t) => t.templateId).map((t) => t.id);
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(new Set(later.tasks.map((t) => t.id)).size).toBe(later.tasks.length);
    for (const tpl of later.templates.filter((t) => t.status === "agreed")) {
      const days = fromTemplate(later, tpl.id).map((t) => t.day);
      expect(new Set(days).size).toBe(days.length);
    }
  });

  test("a moved task is not made again for its old day", () => {
    const s = s0();
    const next = fromTemplate(s, "r-bins").find((t) => t.day > TODAY)!;
    const moved = L.moveTask(s, next.id, ME, L.shiftDay(next.day, 1), NOW);
    const later = L.materialise(moved, L.shiftDay(TODAY, 2));
    expect(fromTemplate(later, "r-bins").filter((t) => t.day === next.day).length).toBe(0);
    expect(task(later, next.id).scheduledDay).toBe(next.day);
  });

  test("there is never more than one task for a template and a scheduled day", () => {
    let s = s0();
    // Reopened, retried, days passing, and even the template's own cursor lost: still one each.
    for (let i = 0; i < 12; i++) s = L.materialise(L.materialise(s, L.shiftDay(TODAY, i)), L.shiftDay(TODAY, i));
    s = L.materialise({ ...s, templates: s.templates.map((t) => ({ ...t, through: undefined })) }, L.shiftDay(TODAY, 12));
    const pairs = s.tasks.filter((t) => t.templateId).map((t) => `${t.templateId}|${t.scheduledDay}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(new Set(s.tasks.map((t) => t.id)).size).toBe(s.tasks.length);
    // The same State and day always give the same result.
    expect(L.materialise(s0(), L.shiftDay(TODAY, 5))).toEqual(L.materialise(s0(), L.shiftDay(TODAY, 5)));
    expect(L.materialise(s, L.shiftDay(TODAY, 12))).toBe(s);
  });

  test("a template proposed to someone else makes nothing until they accept, and nothing if they decline", () => {
    const s = s0();
    const proposed = L.addTemplate(s, ME, { householdId: CALDER, title: "Wipe the hob", assigneeId: TOMAS, repeat: { kind: "daily" }, startDay: TODAY }, NOW);
    const tpl = added(s.templates, proposed.templates)[0];
    expect(tpl.status).toBe("proposed");
    expect(fromTemplate(L.materialise(proposed, L.shiftDay(TODAY, 3)), tpl.id).length).toBe(0);
    const declined = L.answerTemplate(proposed, tpl.id, TOMAS, false, NOW);
    expect(fromTemplate(L.materialise(declined, L.shiftDay(TODAY, 9)), tpl.id).length).toBe(0);
    const agreed = L.answerTemplate(proposed, tpl.id, TOMAS, true, NOW);
    expect(fromTemplate(agreed, tpl.id).length).toBe(L.HORIZON + 1);
    // My own is made the moment I create it.
    const own = L.addTemplate(s, ME, { householdId: CALDER, title: "Open the post", assigneeId: ME, repeat: { kind: "daily" }, startDay: TODAY }, NOW);
    expect(fromTemplate(own, added(s.templates, own.templates)[0].id).length).toBe(L.HORIZON + 1);
  });

  test("ending a template keeps everything already done", () => {
    const s = s0();
    const done = fromTemplate(s, "r-bins").filter((t) => t.doneAt).map((t) => t.id);
    expect(done.length).toBeGreaterThan(0);
    const ended = L.endTemplate(s, "r-bins", ME, NOW);
    expect(done.every((id) => task(ended, id)?.doneAt)).toBe(true);
    const later = L.materialise(ended, L.shiftDay(TODAY, 30));
    expect(fromTemplate(later, "r-bins").filter((t) => t.day > TODAY && !t.doneAt).length).toBe(0);
  });

  test("ending one keeps what was done and stops what was ahead", () => {
    const s = s0();
    const done = fromTemplate(s, "r-bins").filter((t) => t.doneAt).length;
    expect(done).toBeGreaterThan(0);
    // Only the person who carries it can stop it.
    expect(L.endTemplate(s, "r-bins", TOMAS, NOW)).toBe(s);
    expect(L.endTemplate(s, "r-bins", BEA, NOW)).toBe(s);
    const ended = L.endTemplate(s, "r-bins", ME, NOW);
    expect(ended.templates.find((t) => t.id === "r-bins")!.status).toBe("ended");
    expect(fromTemplate(ended, "r-bins").filter((t) => t.doneAt).length).toBe(done);
    expect(fromTemplate(ended, "r-bins").some((t) => !t.doneAt && t.day > TODAY)).toBe(false);
    const later = L.materialise(ended, L.shiftDay(TODAY, 20));
    expect(fromTemplate(later, "r-bins").length).toBe(fromTemplate(ended, "r-bins").length);
  });

  test("a rhythm that never falls on a day is refused", () => {
    const s = s0();
    const base = { householdId: CALDER, title: "Dust", assigneeId: KOFI, startDay: TODAY };
    expect(L.addTemplate(s, KOFI, { ...base, repeat: { kind: "weekdays", weekdays: [] } }, NOW)).toBe(s);
    expect(L.addTemplate(s, KOFI, { ...base, repeat: { kind: "interval", every: 0, unit: "day" } }, NOW)).toBe(s);
    expect(L.addTemplate(s, KOFI, { ...base, title: "  ", repeat: { kind: "daily" } }, NOW)).toBe(s);
  });
});

describe("availability", () => {
  test("a member sets their own level, and a temporary change lasts until its day", () => {
    const s = L.setAvailability(s0(), CALDER, TOMAS, "usual");
    expect(L.availabilityOf(L.activeMembership(s, TOMAS, CALDER), TODAY)).toEqual({ level: "usual", temporary: false });
    const until = L.shiftDay(TODAY, 3);
    const adjusted = L.setAdjustment(s, CALDER, TOMAS, { level: "more", until }, TODAY);
    const m = L.activeMembership(adjusted, TOMAS, CALDER);
    expect(L.availabilityOf(m, until)).toEqual({ level: "more", temporary: true, until });
    expect(L.availabilityOf(m, L.shiftDay(until, 1))).toEqual({ level: "usual", temporary: false });
    expect(L.setAdjustment(s, CALDER, TOMAS, { level: "more", until: L.shiftDay(TODAY, -1) }, TODAY)).toBe(s);
    expect(L.availabilityOf(L.activeMembership(L.setAdjustment(adjusted, CALDER, TOMAS, null, TODAY), TOMAS, CALDER), TODAY).temporary).toBe(false);
  });

  test("it is optional, and belongs to one household only", () => {
    const s = s0();
    expect(L.availabilityOf(L.activeMembership(s, ME, BAKERY), TODAY).level).toBeUndefined();
    expect(L.availabilityOf(L.activeMembership(s, ME, CALDER), TODAY).level).toBe("usual");
    expect(L.setAvailability(s, CALDER, PRIYA, "more")).toBe(s);
  });

  test("only a level is kept: no hours, reasons or notes", () => {
    const s = L.setAdjustment(L.setAvailability(s0(), CALDER, TOMAS, "more"), CALDER, TOMAS, { level: "limited", until: TODAY, ...({ note: "at the doctor's" } as object) }, TODAY);
    const allowed = ["id", "userId", "householdId", "role", "joinedAt", "leftAt", "availability", "adjustment"];
    for (const m of s.memberships) {
      expect(Object.keys(m).every((k) => allowed.includes(k))).toBe(true);
      if (m.adjustment) expect(Object.keys(m.adjustment).sort()).toEqual(["level", "until"]);
    }
  });
});

describe("there is no scoring", () => {
  test("no points, costs, scores, rankings or penalties anywhere in the data", () => {
    let s = s0();
    s = L.setCommitmentMissed(s, "c-3", TOMAS, true, NOW);
    s = L.answerReceipt(s, "o-5", ME, false, NOW);
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (keys.add(k), walk(x));
    };
    walk(s);
    expect([...keys].filter((k) => /point|score|rank|rating|penalt|balance|cost|strike|reputation/i.test(k))).toEqual([]);
  });
});

describe("agreement", () => {
  const propose = (s: State, by: string) => {
    const next = L.proposeClause(s, CALDER, by, { title: "Pets", body: "No pets without everyone saying yes." }, NOW);
    return { next, id: added(s.proposals, next.proposals)[0].id };
  };

  test("any member can propose, and proposing changes nothing in the agreement", () => {
    const s = s0();
    expect(L.roleOf(s, CALDER, KOFI)).toBe("member");
    const { next, id } = propose(s, KOFI);
    expect(next.proposals.find((p) => p.id === id)).toMatchObject({ fromId: KOFI, status: "open", votes: [] });
    expect(agreement(next, CALDER)).toBe(agreement(s, CALDER));
  });

  test("an admin has no way to rewrite it directly: their change is a proposal like anyone's", () => {
    const s = s0();
    expect("addClause" in L).toBe(false);
    const { next } = propose(s, ME);
    expect(agreement(next, CALDER).version).toBe(3);
    expect(agreement(next, CALDER).clauses.length).toBe(7);
  });

  test("approved by every other member, it becomes a new version and the old one is kept", () => {
    const s = s0();
    const before = agreement(s, CALDER);
    const { next, id } = propose(s, KOFI);
    const two = L.voteProposal(L.voteProposal(next, id, ME, true, NOW + 1), id, TOMAS, true, NOW + 2);
    expect(agreement(two, CALDER).version).toBe(3);
    const all = L.voteProposal(two, id, BEA, true, NOW + 3);
    const a = agreement(all, CALDER);
    expect(a.version).toBe(4);
    expect(a.clauses.map((c) => c.title)).toEqual([...before.clauses.map((c) => c.title), "Pets"]);
    expect(a.proposalId).toBe(id);
    // Earlier versions exactly as they were, with who approved them.
    expect(a.history.map((h) => h.version)).toEqual([1, 2, 3]);
    expect(a.history[2].clauses).toEqual(before.clauses);
    expect(a.history[2].adoptedAt).toBe(before.updatedAt);
    for (const sig of before.signatures) expect(a.signatures).toContainEqual(sig);
    // Approving the proposal is approving the new version.
    for (const u of [ME, TOMAS, BEA, KOFI]) expect(L.needsSignature(a, u)).toBe(false);
    const p = all.proposals.find((x) => x.id === id)!;
    expect(p).toMatchObject({ status: "approved", resultVersion: 4 });
    expect(p.votes.map((v) => v.userId)).toEqual([ME, TOMAS, BEA]);
  });

  test("a change to an existing clause works the same way", () => {
    const s = s0();
    const old = agreement(s, CALDER).clauses.find((c) => c.id === "cl-2")!;
    // p-5: Tomás's change to quiet hours, already approved by Bea.
    const done = L.voteProposal(L.voteProposal(s, "p-5", ME, true, NOW), "p-5", KOFI, true, NOW);
    const a = agreement(done, CALDER);
    expect(a.version).toBe(4);
    expect(a.clauses.length).toBe(7);
    expect(a.clauses.find((c) => c.id === "cl-2")!.body).toContain("Ten at night");
    expect(a.history[2].clauses.find((c) => c.id === "cl-2")).toEqual(old);
    // Proposing no change, or a change to a clause that is not there, is refused.
    expect(L.proposeClause(s, CALDER, ME, { clauseId: "cl-2", title: old.title, body: old.body }, NOW)).toBe(s);
    expect(L.proposeClause(s, CALDER, ME, { clauseId: "cl-b1", title: "X", body: "Y" }, NOW)).toBe(s);
  });

  test("the proposer cannot approve their own proposal, and nobody answers twice", () => {
    const { next, id } = propose(s0(), KOFI);
    expect(L.voteProposal(next, id, KOFI, true, NOW)).toBe(next);
    const once = L.voteProposal(next, id, ME, true, NOW);
    expect(L.voteProposal(once, id, ME, true, NOW)).toBe(once);
    expect(L.voteProposal(once, id, ME, false, NOW)).toBe(once);
  });

  test("one rejection closes it, the agreement is untouched and the answers are kept", () => {
    const s = s0();
    const { next, id } = propose(s, KOFI);
    const rejected = L.voteProposal(L.voteProposal(next, id, ME, true, NOW), id, TOMAS, false, NOW);
    const p = rejected.proposals.find((x) => x.id === id)!;
    expect(p.status).toBe("rejected");
    expect(p.votes).toEqual([{ userId: ME, approve: true, at: NOW }, { userId: TOMAS, approve: false, at: NOW }]);
    expect(agreement(rejected, CALDER)).toBe(agreement(s, CALDER));
    expect(L.voteProposal(rejected, id, BEA, true, NOW)).toBe(rejected);
  });

  test("only the proposer withdraws a proposal", () => {
    const { next, id } = propose(s0(), KOFI);
    expect(L.withdrawProposal(next, id, ME, NOW)).toBe(next);
    expect(L.withdrawProposal(next, id, KOFI, NOW).proposals.find((p) => p.id === id)!.status).toBe("withdrawn");
  });

  test("in a home of two, the other person's approval is enough; alone, it is adopted at once", () => {
    const two = L.voteProposal(s0(), "p-b1", ME, true, NOW);
    expect(agreement(two, BAKERY).clauses.map((c) => c.title)).toContain("Phones away at dinner");
    const s = L.createHousehold(s0(), ME, "Larch Avenue", "22", NOW);
    const hid = s.activeHouseholdId!;
    const alone = L.proposeClause(s, hid, ME, { title: "Shoes", body: "Off at the door." }, NOW);
    expect(agreement(alone, hid)).toMatchObject({ version: 1, history: [] });
    expect(agreement(alone, hid).clauses.length).toBe(1);
    expect(L.needsSignature(agreement(alone, hid), ME)).toBe(false);
  });

  test("a proposal no longer waits for someone who has left", () => {
    // p-6: Asha's, approved by Bea and Tomás, waiting only for Kofi.
    const s = L.removeMember(s0(), CALDER, ME, KOFI, NOW);
    expect(s.proposals.find((p) => p.id === "p-6")!.status).toBe("approved");
    expect(agreement(s, CALDER).clauses.map((c) => c.title)).toContain("Bikes");
  });

  test("someone who joined after a version was agreed adds their own approval", () => {
    const s = s0();
    expect(L.needsSignature(agreement(s, BAKERY), ME)).toBe(true);
    const signed = L.signAgreement(s, BAKERY, ME, NOW);
    expect(L.needsSignature(agreement(signed, BAKERY), ME)).toBe(false);
    expect(L.signAgreement(signed, BAKERY, ME, NOW)).toBe(signed);
    expect(L.signAgreement(s, BAKERY, KOFI, NOW)).toBe(s);
  });
});

describe("voluntary offers", () => {
  test("any member can offer a task, with a description, a deadline and a reward, or none", () => {
    const s = s0();
    const deadline = L.shiftDay(TODAY, 2);
    const next = L.addOffer(s, KOFI, CALDER, { title: " Clean my bike ", description: " Chain too ", reward: " A pint ", deadline }, NOW);
    expect(added(s.offers, next.offers)[0]).toMatchObject({ fromId: KOFI, title: "Clean my bike", description: "Chain too", reward: "A pint", deadline, createdAt: NOW });
    const bare = L.addOffer(s, KOFI, CALDER, { title: "Clean my bike", reward: "  " }, NOW);
    expect(added(s.offers, bare.offers)[0].reward).toBeUndefined();
    expect(L.addOffer(s, KOFI, CALDER, { title: "  " }, NOW)).toBe(s);
  });

  test("the reward is on the offer before anyone accepts, and accepting makes the terms agreed", () => {
    const s = s0();
    expect(offer(s, "o-1").reward).toBeTruthy();
    expect(L.offerState(offer(s, "o-1"))).toBe("open");
    const taken = L.takeOffer(s, "o-1", ME, NOW);
    expect(offer(taken, "o-1")).toMatchObject({ takenBy: ME, takenAt: NOW });
    expect(L.offerState(offer(taken, "o-1"))).toBe("accepted");
    // Agreed: the person who offered can no longer take it back, and nobody else can take it.
    expect(L.withdrawOffer(taken, "o-1", KOFI)).toBe(taken);
    expect(L.takeOffer(taken, "o-1", BEA, NOW)).toBe(taken);
  });

  test("you cannot accept your own offer", () => {
    const s = s0();
    expect(L.takeOffer(s, "o-1", KOFI, NOW)).toBe(s);
  });

  test("the reward is delivered by the person who offered it, then confirmed by the person who earned it", () => {
    const s = s0();
    // o-9: Bea's offer, Asha accepted, not done yet. No reward is due before the task is done.
    expect(L.confirmDelivered(s, "o-9", BEA, NOW)).toBe(s);
    // o-4: Asha's offer, Tomás did the task. The coffee is Asha's to give.
    expect(L.offerState(offer(s, "o-4"))).toBe("rewardDue");
    expect(L.confirmDelivered(s, "o-4", TOMAS, NOW)).toBe(s);
    expect(L.answerReceipt(s, "o-4", TOMAS, true, NOW)).toBe(s);
    const delivered = L.confirmDelivered(s, "o-4", ME, NOW);
    expect(offer(delivered, "o-4").deliveredAt).toBe(NOW);
    expect(L.offerState(offer(delivered, "o-4"))).toBe("delivered");
    // The giver cannot confirm receipt for the recipient.
    expect(L.answerReceipt(delivered, "o-4", ME, true, NOW)).toBe(delivered);
    const received = L.answerReceipt(delivered, "o-4", TOMAS, true, NOW + 5);
    expect(offer(received, "o-4").receivedAt).toBe(NOW + 5);
    expect(L.offerState(offer(received, "o-4"))).toBe("settled");
  });

  test("'not received' is a disagreement, ended only by an outcome both accept", () => {
    // o-5: Tomás says the pastries were given; Asha did the task.
    const s = L.answerReceipt(s0(), "o-5", ME, false, NOW);
    expect(L.offerState(offer(s, "o-5"))).toBe("disputed");
    expect(offer(s, "o-5").receiptRefusedAt).toBe(NOW);
    // Not a party, admin or not: no say. An outcome that does not fit: refused.
    expect(L.resolveDispute(s, "o-5", BEA, "received", NOW)).toBe(s);
    expect(L.resolveDispute(s, "o-5", ME, "calledOff", NOW)).toBe(s);
    // I put forward "give it again". Alone, that changes nothing about the offer.
    const one = L.resolveDispute(s, "o-5", ME, "giveAgain", NOW + 1);
    expect(L.offerState(offer(one, "o-5"))).toBe("disputed");
    expect(offer(one, "o-5").deliveredAt).toBe(offer(s, "o-5").deliveredAt);
    expect(L.resolveDispute(one, "o-5", ME, "giveAgain", NOW + 1)).toBe(one);
    // Tomás puts forward something else: still open, both statements kept.
    const two = L.resolveDispute(one, "o-5", TOMAS, "received", NOW + 2);
    expect(L.offerState(offer(two, "o-5"))).toBe("disputed");
    // I accept his: settled as received.
    const both = L.resolveDispute(two, "o-5", ME, "received", NOW + 3);
    expect(L.offerState(offer(both, "o-5"))).toBe("settled");
    expect(offer(both, "o-5").receivedAt).toBe(NOW + 3);
    expect(offer(both, "o-5").disputes).toEqual([
      {
        id: expect.any(String), openedBy: ME, openedAt: NOW, reason: "notReceived", resolvedAt: NOW + 3, outcome: "received",
        responses: [{ userId: ME, at: NOW + 1, outcome: "giveAgain" }, { userId: TOMAS, at: NOW + 2, outcome: "received" }, { userId: ME, at: NOW + 3, outcome: "received" }],
      },
    ]);
    // Or he accepts mine: the reward is owed again.
    const again = L.resolveDispute(one, "o-5", TOMAS, "giveAgain", NOW + 2);
    expect(L.offerState(offer(again, "o-5"))).toBe("rewardDue");
    expect(offer(again, "o-5").disputes[0]).toMatchObject({ outcome: "giveAgain", resolvedAt: NOW + 2 });
    // Settled, it cannot be reopened or re-answered by one side.
    expect(L.resolveDispute(both, "o-5", ME, "giveAgain", NOW + 4)).toBe(both);
  });

  test("an offer without a reward is settled when the task is done", () => {
    const s = L.completeOffer(L.takeOffer(s0(), "o-3", ME, NOW), "o-3", ME, NOW);
    expect(L.offerState(offer(s, "o-3"))).toBe("settled");
    // Only the person who accepted marks the task done.
    const taken = L.takeOffer(s0(), "o-3", ME, NOW);
    expect(L.completeOffer(taken, "o-3", TOMAS, NOW)).toBe(taken);
  });

  test("agreed terms change only when the other party agrees", () => {
    const s = s0();
    const before = offer(s, "o-9");
    const deadline = L.shiftDay(TODAY, 6);
    const asked = L.requestRenegotiation(s, "o-9", ME, { ...before, deadline }, NOW);
    expect(L.offerState(offer(asked, "o-9"))).toBe("renegotiating");
    // Nothing has changed yet, and the person who asked cannot agree to it themselves.
    expect(offer(asked, "o-9")).toMatchObject({ title: before.title, reward: before.reward, deadline: before.deadline });
    expect(L.answerRenegotiation(asked, "o-9", ME, true, NOW)).toBe(asked);
    expect(L.completeOffer(asked, "o-9", ME, NOW)).toBe(asked);
    const agreed = L.answerRenegotiation(asked, "o-9", BEA, true, NOW + 1);
    expect(offer(agreed, "o-9")).toMatchObject({ deadline, renegotiatedAt: NOW + 1 });
    // The request, with everything it asked for and how it was answered, is kept; so are the terms first accepted.
    expect(offer(agreed, "o-9").negotiations).toEqual([
      { id: expect.any(String), byId: ME, at: NOW, terms: { title: before.title, description: before.description, reward: before.reward, deadline }, decision: "accepted", responderId: BEA, decidedAt: NOW + 1 },
    ]);
    expect(offer(agreed, "o-9").acceptedTerms).toEqual({ title: before.title, description: before.description, reward: before.reward, deadline: before.deadline });
    // The other party can ask too.
    expect(L.offerState(offer(L.requestRenegotiation(s, "o-9", BEA, { ...before, reward: "You choose two films" }, NOW), "o-9"))).toBe("renegotiating");
    // Nobody outside the agreement, admin or not, can ask for or answer a change.
    expect(L.requestRenegotiation(s, "o-9", KOFI, { ...before, deadline }, NOW)).toBe(s);
    expect(L.answerRenegotiation(asked, "o-9", TOMAS, true, NOW)).toBe(asked);
    expect(L.offerState(offer(agreed, "o-9"))).toBe("accepted");
    // Asking for the same terms is not a request.
    expect(L.requestRenegotiation(s, "o-9", ME, { ...before }, NOW)).toBe(s);
    // The person who asked can take the request back.
    expect(L.offerState(offer(L.cancelRenegotiation(asked, "o-9", ME, NOW + 1), "o-9"))).toBe("accepted");
    expect(offer(L.cancelRenegotiation(asked, "o-9", ME, NOW + 1), "o-9").negotiations.at(-1)).toMatchObject({ decision: "withdrawn", decidedAt: NOW + 1 });
    expect(L.cancelRenegotiation(asked, "o-9", BEA, NOW + 1)).toBe(asked);
  });

  test("a refused renegotiation is a disagreement, and the original terms stand", () => {
    const s = s0();
    // o-10: Asha's offer, accepted by Kofi, who has asked for a later day.
    expect(L.offerState(offer(s, "o-10"))).toBe("renegotiating");
    const refused = L.answerRenegotiation(s, "o-10", ME, false, NOW);
    expect(L.offerState(offer(refused, "o-10"))).toBe("disputed");
    expect(offer(refused, "o-10").deadline).toBe(offer(s, "o-10").deadline);
    const sorted = L.resolveDispute(L.resolveDispute(refused, "o-10", ME, "termsStand", NOW + 1), "o-10", KOFI, "termsStand", NOW + 2);
    expect(L.offerState(offer(sorted, "o-10"))).toBe("accepted");
    expect(offer(sorted, "o-10")).toMatchObject({ deadline: offer(s, "o-10").deadline, takenBy: KOFI });
    // Or both accept calling it off: the offer is open again, and the disagreement stays on its record.
    const off = L.resolveDispute(L.resolveDispute(refused, "o-10", KOFI, "calledOff", NOW + 1), "o-10", ME, "calledOff", NOW + 2);
    expect(L.offerState(offer(off, "o-10"))).toBe("open");
    expect(offer(off, "o-10").disputes[0]).toMatchObject({ outcome: "calledOff", reason: "changeRefused" });
    // Once the task is done, calling it off is no longer an outcome.
    expect(L.disputeOutcomes(offer(s, "o-11"), L.openDispute(offer(s, "o-11"))!)).toEqual(["received", "giveAgain"]);
  });

  test("calling an agreement off also needs both, and only before the task is done", () => {
    const s = s0();
    const asked = L.requestRenegotiation(s, "o-9", ME, "release", NOW);
    expect(offer(asked, "o-9").takenBy).toBe(ME);
    const open = L.answerRenegotiation(asked, "o-9", BEA, true, NOW);
    expect(L.offerState(offer(open, "o-9"))).toBe("open");
    expect(L.requestRenegotiation(s, "o-4", TOMAS, "release", NOW)).toBe(s);
  });

  test("once the task is done, only what is given in return can still be renegotiated", () => {
    const s = L.requestRenegotiation(s0(), "o-4", ME, { title: "Something easier", reward: "Two coffees" }, NOW);
    expect(L.pendingNegotiation(offer(s, "o-4"))?.terms).toMatchObject({ title: "Take my recycling run on Monday", reward: "Two coffees" });
  });

  test("the example data shows every state", () => {
    const states = new Set(L.scoped(s0().offers, CALDER).map(L.offerState));
    expect([...states].sort()).toEqual(["accepted", "delivered", "disputed", "open", "renegotiating", "rewardDue", "settled"]);
  });
});

describe("promises", () => {
  test("the example data holds each of the seven states", () => {
    const s = s0();
    const state = (id: string) => L.commitmentState(promise(s, id), TODAY);
    expect(state("c-2")).toBe("open");
    expect(state("c-4")).toBe("kept");
    expect(state("c-3")).toBe("overdue");
    expect(state("c-5")).toBe("renegotiation");
    expect(state("c-12")).toBe("renegotiated");
    expect(state("c-9")).toBe("missed");
    expect(state("c-13")).toBe("disputed");
  });

  test("a promise past its day is overdue until its owner marks it kept", () => {
    const s = s0();
    expect(L.setCommitmentKept(s, "c-3", ME, true, NOW)).toBe(s);
    const kept = L.setCommitmentKept(s, "c-3", TOMAS, true, NOW);
    expect(L.commitmentState(promise(kept, "c-3"), TODAY)).toBe("kept");
    expect(L.commitmentState(promise(L.setCommitmentKept(kept, "c-3", TOMAS, false, NOW), "c-3"), TODAY)).toBe("overdue");
  });

  test("only its owner records that a promise did not happen, and can take that back", () => {
    const s = s0();
    expect(L.setCommitmentMissed(s, "c-3", ME, true, NOW)).toBe(s);
    const missed = L.setCommitmentMissed(s, "c-3", TOMAS, true, NOW);
    expect(L.commitmentState(promise(missed, "c-3"), TODAY)).toBe("missed");
    expect(L.commitmentState(promise(L.setCommitmentMissed(missed, "c-3", TOMAS, false, NOW), "c-3"), TODAY)).toBe("overdue");
  });

  test("a new day is a request until another member agrees", () => {
    const s = s0();
    const due = L.shiftDay(TODAY, 5);
    expect(L.requestCommitmentChange(s, "c-2", TOMAS, due, NOW)).toBe(s);
    const asked = L.requestCommitmentChange(s, "c-2", ME, due, NOW);
    expect(L.commitmentState(promise(asked, "c-2"), TODAY)).toBe("renegotiation");
    expect(promise(asked, "c-2").due).toBe(promise(s, "c-2").due);
    expect(L.answerCommitmentChange(asked, "c-2", ME, true, NOW)).toBe(asked);
    expect(L.answerCommitmentChange(asked, "c-2", PRIYA, true, NOW)).toBe(asked);
    const agreed = L.answerCommitmentChange(asked, "c-2", KOFI, true, NOW);
    expect(promise(agreed, "c-2")).toMatchObject({ due, originalDue: promise(s, "c-2").due, renegotiatedAt: NOW });
    expect(L.commitmentState(promise(agreed, "c-2"), TODAY)).toBe("renegotiated");
    const refused = L.answerCommitmentChange(asked, "c-2", KOFI, false, NOW);
    expect(L.commitmentState(promise(refused, "c-2"), TODAY)).toBe("disputed");
    expect(promise(refused, "c-2").due).toBe(promise(s, "c-2").due);
  });

  test("a disagreement about a promise is settled only when both sides agree how", () => {
    const s = s0();
    // c-4 is Bea's, recorded as kept.
    expect(L.disputeCommitment(s, "c-4", BEA, NOW)).toBe(s);
    const disputed = L.disputeCommitment(s, "c-4", ME, NOW);
    expect(L.commitmentState(promise(disputed, "c-4"), TODAY)).toBe("disputed");
    // Someone outside it cannot settle it.
    expect(L.settleCommitmentDispute(disputed, "c-4", KOFI, "kept", NOW)).toBe(disputed);
    // One side saying so is a suggestion, not a settlement.
    const mine = L.settleCommitmentDispute(disputed, "c-4", ME, "missed", NOW + 1);
    expect(L.commitmentState(promise(mine, "c-4"), TODAY)).toBe("disputed");
    expect(L.settleCommitmentDispute(mine, "c-4", ME, "missed", NOW + 2)).toBe(mine);
    // Bea suggests something else: still not settled.
    const hers = L.settleCommitmentDispute(mine, "c-4", BEA, "kept", NOW + 3);
    expect(L.commitmentState(promise(hers, "c-4"), TODAY)).toBe("disputed");
    // I agree to hers: settled as kept.
    const kept = L.settleCommitmentDispute(hers, "c-4", ME, "kept", NOW + 4);
    expect(L.commitmentState(promise(kept, "c-4"), TODAY)).toBe("kept");
    // Or Bea agrees to mine: recorded as missed, by agreement.
    const missed = L.settleCommitmentDispute(mine, "c-4", BEA, "missed", NOW + 3);
    expect(L.commitmentState(promise(missed, "c-4"), TODAY)).toBe("missed");
    expect(promise(missed, "c-4")).toMatchObject({ missedAt: NOW + 3, keptAt: undefined });
    expect(promise(kept, "c-4").events.slice(-4).map((e) => [e.kind, e.byId, e.outcome])).toEqual([
      ["disputed", ME, undefined],
      ["resolutionProposed", ME, "missed"],
      ["resolutionProposed", BEA, "kept"],
      ["resolved", ME, "kept"],
    ]);
  });

  test("overdue is worked out from the date; missed is only ever recorded", () => {
    const s = s0();
    // c-1 is mine, due today. Weeks later nobody has touched it: overdue, never missed.
    for (const days of [1, 7, 60]) {
      const later = L.shiftDay(TODAY, days);
      const synced = L.materialise(s, later);
      expect(L.commitmentState(promise(synced, "c-1"), later)).toBe("overdue");
      expect(promise(synced, "c-1").missedAt).toBeUndefined();
    }
    expect(L.commitmentState(promise(s, "c-1"), TODAY)).toBe("open");
    // Only its owner can record that it did not happen.
    expect(L.setCommitmentMissed(s, "c-1", TOMAS, true, NOW)).toBe(s);
    expect(L.setCommitmentMissed(s, "c-1", BEA, true, NOW)).toBe(s);
    const missed = L.setCommitmentMissed(s, "c-1", ME, true, NOW);
    expect(L.commitmentState(promise(missed, "c-1"), L.shiftDay(TODAY, 3))).toBe("missed");
    expect(promise(missed, "c-1").events.at(-1)).toEqual({ at: NOW, byId: ME, kind: "missed" });
  });

  test("every request to move a promise, and its answer, is kept in order", () => {
    const s = s0();
    const n = promise(s, "c-2").events.length;
    const d1 = L.shiftDay(TODAY, 5);
    const d2 = L.shiftDay(TODAY, 7);
    let x = L.requestCommitmentChange(s, "c-2", ME, d1, NOW);
    x = L.cancelCommitmentChange(x, "c-2", ME, NOW + 1);
    x = L.requestCommitmentChange(x, "c-2", ME, d2, NOW + 2);
    x = L.answerCommitmentChange(x, "c-2", KOFI, true, NOW + 3);
    x = L.setCommitmentKept(x, "c-2", ME, true, NOW + 4);
    expect(promise(x, "c-2").events.slice(n)).toEqual([
      { at: NOW, byId: ME, kind: "newDayRequested", due: d1 },
      { at: NOW + 1, byId: ME, kind: "requestWithdrawn", due: d1 },
      { at: NOW + 2, byId: ME, kind: "newDayRequested", due: d2 },
      { at: NOW + 3, byId: KOFI, kind: "newDayAgreed", due: d2 },
      { at: NOW + 4, byId: ME, kind: "kept" },
    ]);
    const refused = L.answerCommitmentChange(L.requestCommitmentChange(s, "c-2", ME, d1, NOW), "c-2", KOFI, false, NOW + 1);
    expect(promise(refused, "c-2").events.slice(-2).map((e) => e.kind)).toEqual(["newDayRefused", "disputed"]);
  });

  test("nothing in the data totals anyone's missed or overdue promises", () => {
    const text = JSON.stringify(s0());
    for (const word of ["missedCount", "failures", "strikes", "reliability", "unreliable", "score", "rating"]) expect(text.includes(word)).toBe(false);
  });
});

describe("the example data", () => {
  test("opens with today part-way through", () => {
    const s = s0();
    const mine = L.scoped(s.tasks, CALDER).filter((t) => t.day === TODAY && t.assigneeId === ME && t.status === "agreed");
    expect(mine.some((t) => t.doneAt)).toBe(true);
    expect(mine.some((t) => !t.doneAt)).toBe(true);
  });

  test("has a past to look back on and no task made twice", () => {
    const s = s0();
    expect(L.contributionsOf(L.scoped(s.tasks, CALDER), ME).length).toBeGreaterThan(8);
    expect(new Set(s.tasks.map((t) => t.id)).size).toBe(s.tasks.length);
    expect(s.tasks.every((t) => !t.templateId || s.templates.some((tpl) => tpl.id === t.templateId))).toBe(true);
  });
});
