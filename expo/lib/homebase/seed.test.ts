import { describe, expect, test } from "bun:test";

import * as L from "./logic";
import { migrate } from "./migrate";
import { CALDER, ME, seed } from "./seed";

// The examples the app opens with. They are relative to today, so each is checked on every day of a week.
const BASE = new Date(2026, 11, 21, 10, 30).getTime();
const days = Array.from({ length: 7 }, (_, i) => BASE + i * 86_400_000);

describe("the example household", () => {
  test("is Calder House, with Rowan and Aisha as admins and four members", () => {
    const s = seed(BASE);
    expect(s.households.find((h) => h.id === CALDER)?.name).toBe("Calder House");
    const members = L.membersOf(s, CALDER);
    expect(members.map((m) => m.user.name.split(" ")[0]).sort()).toEqual(["Aisha", "Amin", "Rowan", "Tom"]);
    expect(members.filter((m) => m.membership.role === "admin").map((m) => m.user.id).sort()).toEqual(["u-asha", "u-bea"]);
    expect(s.users.find((u) => u.id === ME)?.name).toBe("Rowan Ellis");
    expect(s.users.find((u) => u.id === "u-bea")?.name.startsWith("Aisha")).toBe(true);
    expect(s.users.find((u) => u.id === "u-kofi")?.name.startsWith("Amin")).toBe(true);
    expect(s.users.find((u) => u.id === "u-tomas")?.name.startsWith("Tom")).toBe(true);
  });

  test("today is mine as written, whatever day of the week it is", () => {
    for (const now of days) {
      const s = seed(now);
      const today = L.dayKey(now);
      const mine = L.scoped(s.tasks, CALDER).filter((t) => t.day === today && t.assigneeId === ME && t.status === "agreed");
      expect(mine.map((t) => [t.title, Boolean(t.doneAt)]).sort()).toEqual([["Kitchen reset", false], ["Take out recycling", true]]);
    }
  });

  test("exactly three things wait for my reply", () => {
    for (const now of days) expect(L.waitingOn(seed(now), CALDER, ME).map((w) => w.kind).sort()).toEqual(["handover", "newday", "receipt"]);
  });

  test("two open offers, the first from Tom due in two days, and one under way", () => {
    for (const now of days) {
      const s = seed(now);
      const open = L.openOffersFor(s, CALDER, ME);
      expect(open.length).toBe(2);
      expect(open[0]).toMatchObject({ fromId: "u-tomas", title: "Organise the storage shelf", description: "Sort and tidy the hallway storage.", reward: "Movie night (my treat)", deadline: L.shiftDay(L.dayKey(now), 2) });
      expect(L.scoped(s.offers, CALDER).filter((o) => L.offerBucket(o) === "active").length).toBe(1);
    }
  });

  test("my repeating responsibilities, availability and the agreement are as described", () => {
    const s = seed(BASE);
    const mine = L.scoped(s.templates, CALDER).filter((t) => t.assigneeId === ME && t.status === "agreed");
    expect(mine.map((t) => [t.title, t.repeat])).toEqual([["Water plants", { kind: "weekdays", weekdays: [2, 5] }], ["Clean bathroom", { kind: "weekdays", weekdays: [0] }]]);
    expect(L.availabilityCounts(s, CALDER, L.dayKey(BASE))).toEqual({ usual: 2, more: 1, limited: 1 });
    expect(L.membersOf(s, CALDER).every((m) => !m.membership.adjustment)).toBe(true);
    const a = s.agreements.find((x) => x.householdId === CALDER)!;
    expect(a.version).toBe(3);
    expect(a.clauses.map((c) => c.title)).toEqual(["Shared spaces", "Responsibilities", "Respect & communication", "Offers & rewards"]);
    expect(L.membersOf(s, CALDER).every((m) => !L.needsSignature(a, m.user.id))).toBe(true);
  });

  test("is in the current saved shape, and making the coming days again adds nothing", () => {
    const s = seed(BASE);
    expect(migrate(JSON.parse(JSON.stringify(s)))).toEqual(JSON.parse(JSON.stringify(s)));
    expect(L.materialise(s, L.dayKey(BASE))).toBe(s);
    expect(new Set(s.tasks.map((t) => t.id)).size).toBe(s.tasks.length);
  });

  test("uses made-up names only", () => {
    expect(JSON.stringify(seed(BASE))).not.toContain("Neshan");
  });
});
