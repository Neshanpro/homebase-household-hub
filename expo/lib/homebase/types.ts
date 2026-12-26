// Identity (User) and household membership are separate records: one account, many households over time.
// Everything a household owns carries its householdId, so no screen can read across households.

export type Role = "admin" | "member";

/** How much room a member has this week. A level only: no hours, reasons or explanations are ever stored. */
export type Availability = "limited" | "usual" | "more";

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
  /** The member's usual weekly availability in this household; unset means they have not said. */
  availability?: Availability;
  /** A temporary change, in force up to and including the day `until`. */
  adjustment?: { level: Availability; until: string };
}

export type Repeat =
  | { kind: "daily" }
  /** Every week on the weekday of the template's start day. */
  | { kind: "weekly" }
  /** On chosen weekdays, 0 = Sunday. */
  | { kind: "weekdays"; weekdays: number[] }
  /** Every `every` days or weeks, counted from the template's start day. */
  | { kind: "interval"; every: number; unit: "day" | "week" };

/**
 * A repeating responsibility. It is only the pattern: the dated tasks it produces are separate `Task` records,
 * made once each by `materialise`, and they keep their history when the template ends.
 */
export interface Template {
  id: string;
  householdId: string;
  title: string;
  symbol: string;
  assigneeId: string;
  proposedBy: string;
  /** Proposed for someone else, it produces nothing until they agree. */
  status: "proposed" | "agreed" | "declined" | "ended";
  repeat: Repeat;
  /** Day key of the first occurrence. */
  startDay: string;
  endDay?: string;
  /** The last day tasks have been made for. */
  through?: string;
  createdAt: number;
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
  /** Suggested to someone else, it is theirs only once they accept. */
  status: "proposed" | "agreed" | "declined";
  proposedBy: string;
  /** The repeating responsibility this task came from, if any. */
  templateId?: string;
  /** The assignee asked this member to take it over; nothing changes until they accept. */
  handover?: { toId: string; at: number };
  /** Set when the assignee fulfils it: a done task is that member's contribution record. */
  doneAt?: number;
  /** Members who showed appreciation for the finished contribution. */
  appreciatedBy?: string[];
}

export interface OfferTerms {
  /** The specific task being asked for. */
  title: string;
  description?: string;
  /** What the person offering gives in return, in their own words; optional, and shown before anyone accepts. */
  reward?: string;
  /** Day key the task is wanted by. */
  deadline?: string;
}

export interface Offer extends OfferTerms {
  id: string;
  householdId: string;
  /** Who made the offer, and so who owes the reward. */
  fromId: string;
  createdAt: number;
  /** Who accepted. From here the task and the reward are agreed terms, changed only by both. */
  takenBy?: string;
  takenAt?: number;
  /** When the person who accepted finished the task. */
  doneAt?: number;
  /** When the person who offered said the reward was delivered. */
  deliveredAt?: number;
  /** When the person who did the task confirmed they received it. */
  receivedAt?: number;
  /** When the person who did the task said they had not received it. */
  receiptRefusedAt?: number;
  /** One party asks to change the agreed terms, or to call the agreement off (`release`). */
  renegotiation?: OfferTerms & { byId: string; at: number; release?: boolean };
  renegotiatedAt?: number;
  /** The parties disagree. Open while later than `resolvedAt`. */
  disputedAt?: number;
  /** Parties who have said the disagreement is sorted; both are needed. */
  resolvedBy?: string[];
  resolvedAt?: number;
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
  /** The owner said it did not happen. */
  missedAt?: number;
  /** The owner asks for a new day; another member agrees or not. */
  renegotiation?: { due: string; at: number };
  renegotiatedAt?: number;
  /** The day first promised, kept when the day is changed by agreement. */
  originalDue?: string;
  /** Another member does not agree with how this stands. */
  disputedAt?: number;
  disputedBy?: string;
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

/** A member's suggested addition or change to the agreement. It takes effect only when every other member approves. */
export interface Proposal {
  id: string;
  householdId: string;
  fromId: string;
  /** The clause to change; absent for a new clause. */
  clauseId?: string;
  title: string;
  body: string;
  createdAt: number;
  votes: { userId: string; approve: boolean; at: number }[];
  status: "open" | "approved" | "rejected" | "withdrawn";
  closedAt?: number;
  /** The agreement version this proposal produced. */
  resultVersion?: number;
}

/** A household's shared understanding. Not a legal contract. */
export interface Agreement {
  householdId: string;
  version: number;
  updatedAt: number;
  clauses: Clause[];
  /** The proposal that produced the current version. */
  proposalId?: string;
  /** Every approval of every version, kept. */
  signatures: { userId: string; version: number; at: number }[];
  /** Earlier versions, oldest first, exactly as they were. */
  history: { version: number; clauses: Clause[]; adoptedAt: number; proposalId?: string }[];
}

export interface State {
  v: 2;
  meId: string;
  activeHouseholdId: string | null;
  users: User[];
  households: Household[];
  memberships: Membership[];
  templates: Template[];
  tasks: Task[];
  offers: Offer[];
  commitments: Commitment[];
  thanks: Thanks[];
  agreements: Agreement[];
  proposals: Proposal[];
}
