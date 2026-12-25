import { describe, expect, test } from "bun:test";

import * as L from "./logic";
import { BAKERY, CALDER, FENWICK, ME, seed } from "./seed";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();
const s0 = () => seed(NOW);

describe("household data stays in its household", () => {
  test("nothing scoped to one household belongs to another", () => {
    const s = s0();
    for (const list of [s.tasks, s.offers, s.rewards, s.commitments, s.thanks, s.redemptions]) {
      expect(L.scoped(list, CALDER).every((x) => x.householdId === CALDER)).toBe(true);
      expect(L.scoped(list, BAKERY).some((x) => x.householdId === CALDER)).toBe(false);
    }
  });

  test("points earned in one household do not count in another", () => {
    const s = s0();
    const before = L.balance(s, BAKERY, ME);
    const mine = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId === ME && !t.doneAt)!;
    const after = L.toggleTask(s, mine.id, ME, NOW);
    expect(L.balance(after, CALDER, ME)).toBe(L.balance(s, CALDER, ME) + mine.points);
    expect(L.balance(after, BAKERY, ME)).toBe(before);
  });

  test("members of one household are not listed in another", () => {
    const s = s0();
    const calder = L.membersOf(s, CALDER).map((m) => m.user.id);
    expect(calder).toContain("u-kofi");
    expect(L.membersOf(s, BAKERY).map((m) => m.user.id)).not.toContain("u-kofi");
  });
});

describe("one account, many households over time", () => {
  test("leaving ends the membership but keeps the account and the household's history", () => {
    const s = s0();
    const after = L.leaveHousehold(s, CALDER, ME, NOW);
    expect(after.users.find((u) => u.id === ME)).toBeDefined();
    expect(L.activeMembership(after, ME, CALDER)).toBeUndefined();
    expect(L.scoped(after.tasks, CALDER).length).toBe(L.scoped(s.tasks, CALDER).length);
    expect(after.activeHouseholdId).toBe(BAKERY);
    expect(L.pastHouseholdsOf(after, ME).map((p) => p.household.id)).toContain(CALDER);
  });

  test("joining a past household again adds a new stay and keeps the old one", () => {
    const s = s0();
    const code = s.households.find((h) => h.id === FENWICK)!.inviteCode;
    const after = L.joinByCode(s, ME, code.toLowerCase().replace("-", " "), NOW);
    const stays = after.memberships.filter((m) => m.userId === ME && m.householdId === FENWICK);
    expect(stays.length).toBe(2);
    expect(stays.filter((m) => !m.leftAt).length).toBe(1);
    expect(after.activeHouseholdId).toBe(FENWICK);
  });

  test("a wrong code joins nothing", () => {
    const s = s0();
    expect(L.joinByCode(s, ME, "NOPE-000", NOW)).toBe(s);
  });

  test("a household always keeps an admin", () => {
    let s = s0();
    s = L.setRole(s, CALDER, ME, "u-bea", "member");
    expect(L.setRole(s, CALDER, ME, ME, "member")).toBe(s);
    const left = L.leaveHousehold(s, CALDER, ME, NOW);
    expect(L.membersOf(left, CALDER).some((m) => m.membership.role === "admin")).toBe(true);
  });

  test("only an admin changes roles or removes members", () => {
    const s = s0();
    expect(L.setRole(s, CALDER, "u-kofi", "u-tomas", "admin")).toBe(s);
    expect(L.removeMember(s, CALDER, "u-kofi", "u-tomas", NOW)).toBe(s);
    expect(L.activeMembership(L.removeMember(s, CALDER, ME, "u-kofi", NOW), "u-kofi", CALDER)).toBeUndefined();
  });
});

describe("agreement", () => {
  test("a changed agreement is a new version that everyone signs again", () => {
    const s = s0();
    expect(L.needsSignature(s.agreements.find((a) => a.householdId === CALDER), ME)).toBe(false);
    const changed = L.addClause(s, CALDER, ME, "Bikes", "Bikes live in the shed, not the hallway.", NOW);
    const a = changed.agreements.find((x) => x.householdId === CALDER)!;
    expect(a.version).toBe(4);
    expect(L.needsSignature(a, ME)).toBe(true);
    const signed = L.signAgreement(changed, CALDER, ME, NOW);
    expect(L.needsSignature(signed.agreements.find((x) => x.householdId === CALDER), ME)).toBe(false);
  });

  test("a member who is not an admin cannot change it", () => {
    const s = s0();
    expect(L.addClause(s, CALDER, "u-kofi", "Bikes", "In the shed.", NOW)).toBe(s);
  });
});

describe("points, offers and rewards", () => {
  test("a reward that costs more than you can spend is refused", () => {
    const s = s0();
    const can = L.available(s, CALDER, ME);
    const dear = s.rewards.filter((r) => r.householdId === CALDER).find((r) => r.cost > can)!;
    expect(L.redeem(s, dear.id, ME, NOW)).toBe(s);
    const cheap = s.rewards.filter((r) => r.householdId === CALDER).find((r) => r.cost <= can)!;
    const after = L.redeem(s, cheap.id, ME, NOW);
    expect(L.balance(after, CALDER, ME)).toBe(L.balance(s, CALDER, ME) - cheap.cost);
  });

  test("points promised in an open offer cannot be spent twice", () => {
    const s = s0();
    const can = L.available(s, CALDER, ME);
    const after = L.addOffer(s, ME, CALDER, "Cover my shop run", can, NOW);
    expect(L.available(after, CALDER, ME)).toBe(0);
    expect(L.addOffer(after, ME, CALDER, "Another", 5, NOW)).toBe(after);
  });

  test("a finished offer moves its points from the person who asked to the person who did it", () => {
    let s = s0();
    const offer = s.offers.find((o) => o.id === "o-1")!;
    const mine = L.balance(s, CALDER, ME);
    const theirs = L.balance(s, CALDER, offer.fromId);
    s = L.completeOffer(L.takeOffer(s, offer.id, ME), offer.id, ME, NOW);
    expect(L.balance(s, CALDER, ME)).toBe(mine + offer.points);
    expect(L.balance(s, CALDER, offer.fromId)).toBe(theirs - offer.points);
  });

  test("you cannot take your own offer, or tick someone else's responsibility", () => {
    const s = s0();
    expect(L.takeOffer(s, "o-4", ME)).toBe(s);
    const theirs = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId !== ME && !t.doneAt)!;
    expect(L.toggleTask(s, theirs.id, ME, NOW)).toBe(s);
  });

  test("a thank-you gives the person thanked points, and you cannot thank yourself", () => {
    const s = s0();
    const before = L.balance(s, CALDER, "u-bea");
    expect(L.balance(L.addThanks(s, ME, "u-bea", CALDER, "Cheers", NOW), CALDER, "u-bea")).toBe(before + L.THANKS_POINTS);
    expect(L.addThanks(s, ME, ME, CALDER, "Go me", NOW)).toBe(s);
  });
});

describe("commitments", () => {
  test("a promise past its day is overdue until its owner marks it kept", () => {
    const s = s0();
    const today = L.dayKey(NOW);
    const late = s.commitments.find((c) => c.id === "c-3")!;
    expect(L.commitmentState(late, today)).toBe("overdue");
    expect(L.setCommitmentKept(s, late.id, ME, true, NOW)).toBe(s);
    const kept = L.setCommitmentKept(s, late.id, late.userId, true, NOW);
    expect(L.commitmentState(kept.commitments.find((c) => c.id === late.id)!, today)).toBe("kept");
  });
});

describe("the example data", () => {
  test("opens with today part-way through and a positive balance", () => {
    const s = s0();
    const today = L.dayKey(NOW);
    const mine = L.scoped(s.tasks, CALDER).filter((t) => t.day === today && t.assigneeId === ME);
    expect(mine.filter((t) => t.doneAt).length).toBe(1);
    expect(mine.filter((t) => !t.doneAt).length).toBe(2);
    expect(L.available(s, CALDER, ME)).toBeGreaterThan(40);
  });
});
