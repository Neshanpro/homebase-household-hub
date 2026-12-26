import type { State, User } from "./types";

/** Nobody: what the app holds before saved data has been read, and after leaving the demo. Never saved. */
export const NOBODY: User = { id: "u-none", name: "", initials: "", color: "#9DB2EE", about: "", since: 0 };

/**
 * Data with one person in it and nothing else: no household, no examples. It is what a real account starts
 * from ("account"), and the placeholder held while nothing is loaded ("demo" with NOBODY).
 */
export function emptyState(user: User = NOBODY, workspace: State["workspace"] = "demo"): State {
  return {
    v: 6, workspace, meId: user.id, activeHouseholdId: null, users: [user], households: [], memberships: [], templates: [], tasks: [], taskChanges: [],
    offers: [], offerMarks: [], commitments: [], thanks: [], agreements: [], proposals: [],
  };
}
