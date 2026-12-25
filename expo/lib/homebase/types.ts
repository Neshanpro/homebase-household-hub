// Identity (User) and household membership are separate records: one account, many households over time.
// Everything a household owns carries its householdId, so no screen can read across households.

export type Role = "admin" | "member";

/** A person's persistent HOMEBASE account. Nothing here belongs to any one household. */
export interface User {
  id: string;
  name: string;
  initials: string;
  color: string;
  about: string;
  /** When the account was created, ms. */
  since: number;
}

export interface Household {
  id: string;
  /** Street or building name, such as "Calder Street". */
  name: string;
  /** What is on the door: "14", "2B". */
  number: string;
  inviteCode: string;
  createdAt: number;
}

/** One stay in one household. Leaving sets `leftAt`; joining again adds a new record. */
export interface Membership {
  id: string;
  userId: string;
  householdId: string;
  role: Role;
  joinedAt: number;
  leftAt?: number;
}

export interface Task {
  id: string;
  householdId: string;
  title: string;
  /** SF Symbol name; lib/symbols maps it for Android. */
  symbol: string;
  assigneeId: string;
  /** Day key, YYYY-MM-DD. */
  day: string;
  points: number;
  doneAt?: number;
}

export interface Offer {
  id: string;
  householdId: string;
  fromId: string;
  title: string;
  points: number;
  createdAt: number;
  takenBy?: string;
  doneAt?: number;
}

export interface Reward {
  id: string;
  householdId: string;
  title: string;
  cost: number;
  symbol: string;
}

export interface Redemption {
  id: string;
  householdId: string;
  rewardId: string;
  userId: string;
  at: number;
}

export interface Commitment {
  id: string;
  householdId: string;
  userId: string;
  text: string;
  /** Day key the promise is due. */
  due: string;
  createdAt: number;
  keptAt?: number;
}

export interface Thanks {
  id: string;
  householdId: string;
  fromId: string;
  toId: string;
  message: string;
  at: number;
}

export interface Clause {
  id: string;
  title: string;
  body: string;
}

export interface Agreement {
  householdId: string;
  version: number;
  updatedAt: number;
  clauses: Clause[];
  signatures: { userId: string; version: number; at: number }[];
}

export interface State {
  v: 1;
  meId: string;
  activeHouseholdId: string | null;
  users: User[];
  households: Household[];
  memberships: Membership[];
  tasks: Task[];
  offers: Offer[];
  rewards: Reward[];
  redemptions: Redemption[];
  commitments: Commitment[];
  thanks: Thanks[];
  agreements: Agreement[];
}
