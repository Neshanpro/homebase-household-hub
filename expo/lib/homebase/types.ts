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
  /** A short bio the person writes themselves; may be empty. */
  about: string;
  /** When the account was created, ms. */
  since: number;
  /** Set once the person has edited their own profile: they are then shown by their initials, never an example portrait. */
  avatar?: "initials";
}

export interface Household {
  id: string;
  /** What its members call it. A name only: no street address or door number is asked for or kept apart. */
  name: string;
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
  status: "proposed" | "agreed" | "declined" | "ended" | "withdrawn";
  /** When the person it was proposed to accepted or declined. */
  answeredAt?: number;
  /** When its proposer closed it after it was declined. The record of the proposal and the answer stays. */
  withdrawnAt?: number;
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
  status: "proposed" | "agreed" | "declined" | "withdrawn";
  proposedBy: string;
  /** When the person it was suggested to accepted or declined. */
  answeredAt?: number;
  /** When its proposer closed it after it was declined. The record of the suggestion and the answer stays. */
  withdrawnAt?: number;
  /** The repeating responsibility this task came from, if any. */
  templateId?: string;
  /** The day the template scheduled it for. With `templateId` it identifies the task: one per template and day, ever. */
  scheduledDay?: string;
  /** Set when the assignee fulfils it: a done task is that member's contribution record. */
  doneAt?: number;
  /** Members who showed appreciation for the finished contribution. */
  appreciatedBy?: string[];
}

/**
 * One request to change a task: hand it to someone else, or move its day. Records are only ever added and
 * answered, never edited or removed, so who was responsible when, and who agreed to what, stays on the record.
 */
export interface TaskChange {
  id: string;
  householdId: string;
  taskId: string;
  kind: "handover" | "move";
  requesterId: string;
  /** Who held the task, and its day, when the request was made. */
  fromAssigneeId: string;
  fromDay: string;
  /** What was asked for. A handover keeps the day; a move keeps the assignee. */
  toAssigneeId: string;
  toDay: string;
  requestedAt: number;
  /** Unanswered, nothing has changed: the task is still with `fromAssigneeId` on `fromDay`. */
  decision?: "accepted" | "declined" | "withdrawn";
  responderId?: string;
  decidedAt?: number;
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

/** One request to change agreed terms, and how the other party answered. Added to, never edited away. */
export interface OfferNegotiation {
  id: string;
  byId: string;
  at: number;
  /** The terms asked for. */
  terms: OfferTerms;
  /** A request to call the agreement off rather than change it. */
  release?: boolean;
  decision?: "accepted" | "declined" | "withdrawn";
  responderId?: string;
  decidedAt?: number;
}

/**
 * How a disagreement is settled. About a reward: it was received after all, or it is to be given again.
 * About a refused change: the agreed terms stand, or the agreement is called off.
 */
export type OfferOutcome = "received" | "giveAgain" | "termsStand" | "calledOff";

/** A disagreement between the two parties, with every outcome either of them has put forward. */
export interface OfferDispute {
  id: string;
  openedBy: string;
  openedAt: number;
  reason: "notReceived" | "changeRefused";
  /** The refused request, when that is what opened it. */
  negotiationId?: string;
  /** Each outcome a party has put forward, oldest first, never edited. It is settled when one accepts the other's. */
  responses: { userId: string; at: number; outcome: OfferOutcome }[];
  resolvedAt?: number;
  /** The outcome both accepted. */
  outcome?: OfferOutcome;
  /** Closed without an agreed outcome, because one of the two people left the household. Never an agreement. */
  closedAt?: number;
  closedBecause?: "departed";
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
  /** The terms exactly as they were when accepted, kept whatever is renegotiated later. */
  acceptedTerms?: OfferTerms;
  /** When the person who accepted finished the task. */
  doneAt?: number;
  /** When the person who offered said the reward was delivered. */
  deliveredAt?: number;
  /** When the person who did the task confirmed they received it. */
  receivedAt?: number;
  /** When the person who did the task said they had not received it. */
  receiptRefusedAt?: number;
  /** Every request to change the agreed terms, oldest first. The one without a decision is pending. */
  negotiations: OfferNegotiation[];
  renegotiatedAt?: number;
  /** Every disagreement, oldest first. The one without `resolvedAt` is open. */
  disputes: OfferDispute[];
  /** Closed without being carried out, because one of its two people is no longer in the household. The record stays. */
  closedAt?: number;
  closedBecause?: "departed";
}

/** One member's own mark on an offer: saved for later, or put aside. Nobody else sees it and it changes nothing about the offer. */
export interface OfferMark {
  offerId: string;
  userId: string;
  kind: "saved" | "hidden";
}

/** One thing that happened to a promise. The list is only ever added to. */
export interface CommitmentEvent {
  at: number;
  byId: string;
  kind: "newDayRequested" | "newDayAgreed" | "newDayRefused" | "requestWithdrawn" | "kept" | "keptUndone" | "missed" | "missedUndone" | "disputed" | "resolutionProposed" | "resolved" | "closedUnresolved";
  /** The day involved, for new-day events. */
  due?: string;
  /** How a disagreement was, or is proposed to be, settled. */
  outcome?: "kept" | "missed" | "open";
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
  /** A recorded outcome, never automatic: the owner said it did not happen, or both sides of a disagreement settled on that. */
  missedAt?: number;
  /** The owner asks for a new day; another member agrees or not. */
  renegotiation?: { due: string; at: number };
  renegotiatedAt?: number;
  /** The day first promised, kept when the day is changed by agreement. */
  originalDue?: string;
  /** Another member does not agree with how this stands. */
  disputedAt?: number;
  disputedBy?: string;
  /** How one side proposes to settle the disagreement; it applies only when the other side agrees to the same. */
  resolution?: { outcome: "kept" | "missed" | "open"; byId: string; at: number };
  /** A disagreement closed without an agreed outcome, because one of the two people left the household. */
  closedAt?: number;
  closedBecause?: "departed";
  /** Everything that has happened to this promise, oldest first. */
  events: CommitmentEvent[];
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
  v: 6;
  /**
   * What this data is. "demo" is the example household, made only by Explore demo and kept on this phone.
   * "account" is a real person's own data, which starts empty: no example household is ever put into it.
   */
  workspace: "demo" | "account";
  meId: string;
  activeHouseholdId: string | null;
  users: User[];
  households: Household[];
  memberships: Membership[];
  templates: Template[];
  tasks: Task[];
  /** Append-only record of handover and move requests. */
  taskChanges: TaskChange[];
  offers: Offer[];
  /** Members' own saved and put-aside marks on offers. */
  offerMarks: OfferMark[];
  commitments: Commitment[];
  thanks: Thanks[];
  agreements: Agreement[];
  proposals: Proposal[];
}
