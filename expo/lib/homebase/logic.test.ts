import { describe, expect, test } from "bun:test";

import * as L from "./logic";
import { BAKERY, CALDER, FENWICK, ME, seed } from "./seed";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();
const s0 = () => seed(NOW);
const offer = (s: ReturnType<typeof seed>, id: string) => s.offers.find((o) => o.id === id)!;

describe("household data stays in its household", () => {
  test("nothing scoped to one household belongs to another", () => {
    const s = s0();
    for (const list of [s.tasks, s.offers, s.commitments, s.thanks]) {
      expect(L.scoped(list, CALDER).every((x) => x.householdId === CALDER)).toBe(true);
      expect(L.scoped(list, BAKERY).some((x) => x.householdId === CALDER)).toBe(false);
    }
  });

  test("a contribution in one household does not show in another's history", () => {
    const s = s0();
    const before = L.contributionsOf(L.scoped(s.tasks, BAKERY), ME).length;
    const mine = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId === ME && !t.doneAt)!;
    const after = L.toggleTask(s, mine.id, ME, NOW);
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), ME).length).toBe(L.contributionsOf(L.scoped(s.tasks, CALDER), ME).length + 1);
    expect(L.contributionsOf(L.scoped(after.tasks, BAKERY), ME).length).toBe(before);
  });

  test("members of one household are not listed in another", () => {
    const s = s0();
    expect(L.membersOf(s, CALDER).map((m) => m.user.id)).toContain("u-kofi");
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

  test("the same rules hold for a home of two", () => {
    const s = s0();
    expect(L.membersOf(s, BAKERY).length).toBe(2);
    const o = L.scoped(s.offers, BAKERY)[0];
    expect(L.offerState(offer(L.takeOffer(s, o.id, ME), o.id))).toBe("agreed");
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

describe("regular responsibilities", () => {
  test("fulfilling one adds it to the member's contribution record", () => {
    const s = s0();
    const mine = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId === ME && !t.doneAt)!;
    const after = L.toggleTask(s, mine.id, ME, NOW);
    expect(L.contributionsOf(L.scoped(after.tasks, CALDER), ME)[0].id).toBe(mine.id);
  });

  test("other members can appreciate a finished contribution, the person who did it cannot", () => {
    const s = s0();
    const mine = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId === ME && !t.doneAt)!;
    expect(L.toggleAppreciation(s, mine.id, "u-bea")).toBe(s); // not done yet
    const done = L.toggleTask(s, mine.id, ME, NOW);
    expect(L.toggleAppreciation(done, mine.id, ME)).toBe(done);
    const liked = L.toggleAppreciation(done, mine.id, "u-bea");
    expect(liked.tasks.find((t) => t.id === mine.id)!.appreciatedBy).toEqual(["u-bea"]);
    expect(L.toggleAppreciation(done, mine.id, "u-priya")).toBe(done); // not in this household
  });

  test("you cannot tick someone else's responsibility", () => {
    const s = s0();
    const theirs = s.tasks.find((t) => t.householdId === CALDER && t.assigneeId !== ME && !t.doneAt)!;
    expect(L.toggleTask(s, theirs.id, ME, NOW)).toBe(s);
  });

  test("a thank-you is recorded for the person thanked, and you cannot thank yourself", () => {
    const s = s0();
    const after = L.addThanks(s, ME, "u-bea", CALDER, "Cheers", NOW);
    expect(after.thanks.length).toBe(s.thanks.length + 1);
    expect(L.addThanks(s, ME, ME, CALDER, "Go me", NOW)).toBe(s);
  });

  test("there are no points, costs or scores anywhere in the data", () => {
    const s = s0() as unknown as Record<string, unknown>;
    expect(JSON.stringify(s)).not.toMatch(/"(points|cost|score|rank)"/);
    expect(s.rewards).toBeUndefined();
    expect(s.redemptions).toBeUndefined();
  });
});

describe("voluntary offers", () => {
  test("any member can offer a task, with or without a reward", () => {
    const s = s0();
    const withReward = L.addOffer(s, "u-kofi", CALDER, "Water my herbs while I'm away", "  A jar of chilli oil ", NOW);
    expect(withReward.offers.at(-1)!.reward).toBe("A jar of chilli oil");
    const without = L.addOffer(s, "u-kofi", CALDER, "Lend me your drill", "  ", NOW);
    expect(without.offers.at(-1)!.reward).toBeUndefined();
    expect(L.addOffer(s, "u-kofi", CALDER, " ", "Cake", NOW)).toBe(s);
    expect(L.addOffer(s, "u-priya", CALDER, "Not my house", "", NOW)).toBe(s);
  });

  test("the reward is on the offer before anyone accepts, and accepting makes it a mutual commitment", () => {
    const s = s0();
    expect(L.offerState(offer(s, "o-1"))).toBe("open");
    expect(offer(s, "o-1").reward).toBeTruthy();
    const agreed = L.takeOffer(s, "o-1", ME);
    expect(L.offerState(offer(agreed, "o-1"))).toBe("agreed");
    expect(offer(agreed, "o-1").reward).toBe(offer(s, "o-1").reward);
    expect(L.takeOffer(agreed, "o-1", "u-bea")).toBe(agreed);
  });

  test("you cannot accept your own offer", () => {
    const s = L.addOffer(s0(), ME, CALDER, "Cover my shop run", "Lunch", NOW);
    expect(L.takeOffer(s, s.offers.at(-1)!.id, ME)).toBe(s);
  });

  test("only the person who offered confirms the reward was delivered, and only after the task is done", () => {
    const s = L.takeOffer(s0(), "o-1", ME);
    expect(L.confirmDelivered(s, "o-1", "u-kofi", NOW)).toBe(s);
    const done = L.completeOffer(s, "o-1", ME, NOW);
    expect(L.offerState(offer(done, "o-1"))).toBe("rewardDue");
    expect(L.confirmDelivered(done, "o-1", ME, NOW)).toBe(done);
    const delivered = L.confirmDelivered(done, "o-1", "u-kofi", NOW);
    expect(L.offerState(offer(delivered, "o-1"))).toBe("settled");
  });

  test("the recipient can confirm receipt once it is marked delivered", () => {
    const done = L.completeOffer(L.takeOffer(s0(), "o-1", ME), "o-1", ME, NOW);
    expect(L.confirmReceived(done, "o-1", ME, NOW)).toBe(done);
    const delivered = L.confirmDelivered(done, "o-1", "u-kofi", NOW);
    expect(L.confirmReceived(delivered, "o-1", "u-kofi", NOW)).toBe(delivered);
    expect(offer(L.confirmReceived(delivered, "o-1", ME, NOW), "o-1").receivedAt).toBe(NOW);
  });

  test("an offer without a reward is settled when the task is done", () => {
    const s = L.completeOffer(L.takeOffer(s0(), "o-3", ME), "o-3", ME, NOW);
    expect(L.offerState(offer(s, "o-3"))).toBe("settled");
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
  test("opens with today part-way through", () => {
    const s = s0();
    const today = L.dayKey(NOW);
    const mine = L.scoped(s.tasks, CALDER).filter((t) => t.day === today && t.assigneeId === ME);
    expect(mine.filter((t) => t.doneAt).length).toBe(1);
    expect(mine.filter((t) => !t.doneAt).length).toBe(2);
  });
});
