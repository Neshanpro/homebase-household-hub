import { useEffect } from "react";

import { useNow } from "@/components/native";

import { activeMembership, dayKey, membersOf } from "./logic";
import { syncDay, useHomebase } from "./store";

/** The signed-in person and the household they are looking at. Screens take all household data from `hid`. */
export function useHouse() {
  const s = useHomebase();
  const clock = useNow("minute");
  const now = clock.getTime();
  const today = dayKey(now);
  // A new day: repeating responsibilities get their dated tasks, once.
  useEffect(() => syncDay(today), [today]);
  const me = s.users.find((u) => u.id === s.meId)!;
  const membership = s.activeHouseholdId ? activeMembership(s, s.meId, s.activeHouseholdId) : undefined;
  const household = membership ? (s.households.find((h) => h.id === membership.householdId) ?? null) : null;
  return {
    s,
    me,
    now,
    today,
    household,
    hid: household?.id ?? "",
    membership,
    admin: membership?.role === "admin",
    members: household ? membersOf(s, household.id) : [],
  };
}
