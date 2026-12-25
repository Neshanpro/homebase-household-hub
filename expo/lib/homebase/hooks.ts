import { useNow } from "@/components/native";

import { activeMembership, dayKey, membersOf } from "./logic";
import { useHomebase } from "./store";

/** The signed-in person and the household they are looking at. Screens take all household data from `hid`. */
export function useHouse() {
  const s = useHomebase();
  const clock = useNow("minute");
  const now = clock.getTime();
  const me = s.users.find((u) => u.id === s.meId)!;
  const membership = s.activeHouseholdId ? activeMembership(s, s.meId, s.activeHouseholdId) : undefined;
  const household = membership ? (s.households.find((h) => h.id === membership.householdId) ?? null) : null;
  return {
    s,
    me,
    now,
    today: dayKey(now),
    household,
    hid: household?.id ?? "",
    admin: membership?.role === "admin",
    members: household ? membersOf(s, household.id) : [],
  };
}
