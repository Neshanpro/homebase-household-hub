import { describe, expect, test } from "bun:test";

import { CALDER, ME, seed } from "./fixture";
import * as L from "./logic";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();

describe("your own profile", () => {
  test("a new name and bio are trimmed, the initials follow the name, and the id stays the same", () => {
    const s0 = seed(NOW);
    const s = L.updateProfile(s0, ME, ME, { name: "  Sam   Okoro ", about: "  Works nights.  " });
    const me = s.users.find((u) => u.id === ME)!;
    expect(me).toMatchObject({ id: ME, name: "Sam Okoro", about: "Works nights.", initials: "SO", avatar: "initials" } /* initials, not an example portrait */);
    expect(s.meId).toBe(ME);
    expect(s.users.length).toBe(s0.users.length);
  });

  test("the new name shows everywhere the person appears, because records carry the id, not the name", () => {
    const s = L.updateProfile(seed(NOW), ME, ME, { name: "Sam Okoro", about: "" });
    expect(L.membersOf(s, CALDER).find((m) => m.user.id === ME)!.user.name).toBe("Sam Okoro");
    expect(JSON.stringify({ tasks: s.tasks, offers: s.offers, commitments: s.commitments, thanks: s.thanks })).toBe(JSON.stringify({ tasks: seed(NOW).tasks, offers: seed(NOW).offers, commitments: seed(NOW).commitments, thanks: seed(NOW).thanks }));
  });

  test("an empty name, a name over 40 characters or a bio over 160 is refused", () => {
    const s = seed(NOW);
    expect(L.updateProfile(s, ME, ME, { name: "   ", about: "" })).toBe(s);
    expect(L.updateProfile(s, ME, ME, { name: "x".repeat(41), about: "" })).toBe(s);
    expect(L.updateProfile(s, ME, ME, { name: "Sam", about: "x".repeat(161) })).toBe(s);
    expect(L.updateProfile(s, ME, ME, { name: "x".repeat(40), about: "y".repeat(160) })).not.toBe(s);
  });

  test("nothing changes when nothing was changed", () => {
    const s = seed(NOW);
    const me = s.users.find((u) => u.id === ME)!;
    expect(L.updateProfile(s, ME, ME, { name: me.name, about: me.about })).toBe(s);
  });

  test("nobody can edit someone else's profile, admin or not", () => {
    const s = seed(NOW);
    expect(L.updateProfile(s, ME, "u-bea", { name: "Changed", about: "" })).toBe(s);
    expect(L.updateProfile(s, "u-bea", "u-bea", { name: "Changed", about: "" })).toBe(s);
  });

  test("availability is not part of the profile: it stays with each household", () => {
    const s0 = seed(NOW);
    const s = L.updateProfile(s0, ME, ME, { name: "Sam Okoro", about: "" });
    expect(s.memberships).toBe(s0.memberships);
  });

  test("initials come from the first and last word", () => {
    expect([L.initialsOf("Rowan Ellis"), L.initialsOf("sam"), L.initialsOf("Ana María de la Cruz"), L.initialsOf("  ")]).toEqual(["RE", "S", "AC", ""]);
  });
});
