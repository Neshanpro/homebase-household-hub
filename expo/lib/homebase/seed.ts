import { dayKey, keyToDate, materialise, occursOn, shiftDay } from "./logic";
import type { Agreement, Commitment, CommitmentEvent, Membership, Offer, Proposal, Repeat, State, Task, Template, Thanks } from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

// Internal ids are kept from the first examples; only what is shown changed.
export const ME = "u-asha";
export const CALDER = "h-calder";
export const BAKERY = "h-bakery";
export const FENWICK = "h-fenwick";

// A small, repeatable spread so the example past has off days in the same places every launch.
const skip = (a: number, b: number) => (a * 31 + b * 17 + a * b * 7) % 11 === 3;

/** The app's example data: three weeks of Calder House, with today already under way. Every date is relative to today. */
export function seed(now: number = Date.now()): State {
  const today = dayKey(now);
  const at = (offset: number, hour: number) => {
    const d = keyToDate(shiftDay(today, offset));
    d.setHours(hour, 10, 0, 0);
    return d.getTime();
  };

  const users = [
    { id: ME, name: "Neshan", initials: "N", color: "#9DB2EE", about: "Early riser. Owns the good screwdriver set and waters everything green.", since: now - 640 * DAY },
    { id: "u-tomas", name: "Tom Whitfield", initials: "TW", color: "#E8BE7E", about: "Night shifts at the hospital most weeks. The bike in the hallway is mine, sorry.", since: now - 410 * DAY },
    { id: "u-bea", name: "Aisha Rahman", initials: "AR", color: "#DDA6C6", about: "Works from the back room. Keeps the hallway in order.", since: now - 300 * DAY },
    { id: "u-kofi", name: "Amin Hossain", initials: "AH", color: "#8FCDB4", about: "Chef, so rarely home for dinner and never short of leftovers.", since: now - 190 * DAY },
    { id: "u-priya", name: "Priya Nair", initials: "PN", color: "#BFB0EA", about: "Neshan's partner. Illustrator, works from the flat above the old bakery.", since: now - 500 * DAY },
    { id: "u-lena", name: "Lena Fischer", initials: "LF", color: "#B7C68A", about: "Still at Fenwick Road.", since: now - 700 * DAY },
  ];

  const households = [
    { id: CALDER, name: "Calder House", number: "", inviteCode: "CALD-7QK", createdAt: now - 290 * DAY },
    { id: BAKERY, name: "The Old Bakery", number: "2", inviteCode: "BAKE-M4T", createdAt: now - 120 * DAY },
    { id: FENWICK, name: "Fenwick Road", number: "9", inviteCode: "FENW-92L", createdAt: now - 640 * DAY },
  ];

  // Availability is a level only. Nothing says why.
  const memberships: Membership[] = [
    { id: "m-1", userId: ME, householdId: CALDER, role: "admin", joinedAt: now - 290 * DAY, availability: "usual" },
    { id: "m-2", userId: "u-tomas", householdId: CALDER, role: "member", joinedAt: now - 288 * DAY, availability: "limited" },
    { id: "m-3", userId: "u-bea", householdId: CALDER, role: "admin", joinedAt: now - 250 * DAY, availability: "more" },
    { id: "m-4", userId: "u-kofi", householdId: CALDER, role: "member", joinedAt: now - 96 * DAY, availability: "usual" },
    { id: "m-5", userId: "u-priya", householdId: BAKERY, role: "admin", joinedAt: now - 120 * DAY, availability: "usual" },
    { id: "m-6", userId: ME, householdId: BAKERY, role: "member", joinedAt: now - 60 * DAY },
    { id: "m-8", userId: "u-lena", householdId: FENWICK, role: "admin", joinedAt: now - 640 * DAY },
    { id: "m-9", userId: ME, householdId: FENWICK, role: "member", joinedAt: now - 640 * DAY, leftAt: now - 292 * DAY },
  ];

  // ---- repeating responsibilities: the pattern, kept apart from the dated tasks made from it ----
  const START = shiftDay(today, -28);
  /** The first day on or after `from` that falls on `weekday` (0 = Sunday). */
  const onOrAfter = (from: string, weekday: number) => shiftDay(from, (weekday - keyToDate(from).getDay() + 7) % 7);
  // Each is made up to and including today, so the examples for today are exactly the ones written out below.
  const tpl = (id: string, householdId: string, title: string, symbol: string, assigneeId: string, proposedBy: string, repeat: Repeat, startDay = START): Template => ({
    id, householdId, title, symbol, assigneeId, proposedBy, repeat, startDay, status: "agreed", through: today, createdAt: now - 28 * DAY,
  });
  const agreedTemplates: Template[] = [
    tpl("r-plants", CALDER, "Water plants", "leaf", ME, ME, { kind: "weekdays", weekdays: [2, 5] }),
    tpl("r-bath", CALDER, "Clean bathroom", "drop", ME, "u-bea", { kind: "weekdays", weekdays: [0] }),
    tpl("r-hall", CALDER, "Hallway and stairs", "house", "u-bea", "u-bea", { kind: "weekdays", weekdays: [6] }),
    tpl("r-bins", CALDER, "Take out the bins", "trash", "u-tomas", "u-tomas", { kind: "weekdays", weekdays: [1, 4] }),
    tpl("r-vacuum", CALDER, "Vacuum the living room", "house", "u-kofi", "u-kofi", { kind: "weekdays", weekdays: [3, 6] }),
    tpl("r-shop", CALDER, "Shared shop", "cart", "u-bea", "u-kofi", { kind: "weekdays", weekdays: [0] }),
    tpl("r-towels", CALDER, "Wash the tea towels", "drop", "u-kofi", "u-kofi", { kind: "interval", every: 3, unit: "day" }),
    tpl("r-fridge", CALDER, "Clear out the fridge", "fork.knife", "u-tomas", "u-bea", { kind: "interval", every: 2, unit: "week" }, onOrAfter(START, 3)),
    // A home of two: the same rules work for a couple as for a flat-share.
    tpl("r-cook-a", BAKERY, "Cook dinner", "fork.knife", ME, ME, { kind: "weekdays", weekdays: [1, 3, 5] }),
    tpl("r-cook-p", BAKERY, "Cook dinner", "fork.knife", "u-priya", "u-priya", { kind: "weekdays", weekdays: [2, 4, 6] }),
    tpl("r-laundry", BAKERY, "Laundry", "drop", "u-priya", "u-priya", { kind: "weekly" }, onOrAfter(START, 0)),
  ];
  const templates: Template[] = [
    ...agreedTemplates,
    // Proposed for someone else: nothing is scheduled until they agree.
    { id: "r-post", householdId: CALDER, title: "Sort the post and parcels", symbol: "checklist", assigneeId: "u-kofi", proposedBy: ME, repeat: { kind: "weekly" }, startDay: onOrAfter(shiftDay(today, 1), 5), status: "proposed", createdAt: now - 7 * HOUR },
    { id: "r-oven", householdId: CALDER, title: "Clean the oven", symbol: "checklist", assigneeId: "u-tomas", proposedBy: "u-bea", repeat: { kind: "interval", every: 4, unit: "week" }, startDay: onOrAfter(shiftDay(today, 2), 6), status: "proposed", createdAt: now - 30 * HOUR },
  ];

  const rest = (id: string) => ["u-tomas", "u-bea", "u-kofi", ME].filter((u) => u !== id);
  const tasks: Task[] = [];
  agreedTemplates.forEach((t, i) => {
    const inHouse = t.householdId === CALDER;
    for (let offset = -21; offset < 0; offset++) {
      const day = shiftDay(today, offset);
      if (!occursOn(t, day)) continue;
      const done = !skip(offset + 21, i);
      tasks.push({
        id: `t-${t.id}-${day}`, householdId: t.householdId, title: t.title, symbol: t.symbol, assigneeId: t.assigneeId, day, status: "agreed", proposedBy: t.proposedBy, templateId: t.id, scheduledDay: day,
        doneAt: done ? at(offset, 19) : undefined,
        appreciatedBy: done && inHouse && (offset + 21 + i) % 3 === 0 ? [rest(t.assigneeId)[(offset + 21) % 3]] : undefined,
      });
    }
  });

  // Today, part-way through.
  const earlier = Math.min(at(0, 8), now - 20 * 60_000);
  const oneOff = (id: string, householdId: string, title: string, assigneeId: string, day: string, more: Partial<Task> = {}): Task => ({
    id, householdId, title, symbol: "checklist", assigneeId, day, status: "agreed", proposedBy: assigneeId, ...more,
  });
  tasks.push(
    oneOff("t-kitchen", CALDER, "Kitchen reset", ME, today),
    oneOff("t-recycling", CALDER, "Take out recycling", ME, today, { doneAt: earlier, appreciatedBy: ["u-kofi"] }),
    oneOff("t-bins-y", CALDER, "Take out the bins", ME, shiftDay(today, -1), { doneAt: at(-1, 18), appreciatedBy: ["u-bea"] }),
    oneOff("t-hob", CALDER, "Wipe down the hob", "u-bea", today, { doneAt: earlier }),
    oneOff("t-step", CALDER, "Sweep the front step", "u-tomas", today),
    oneOff("t-dishwasher", CALDER, "Empty the dishwasher", "u-kofi", today, { doneAt: earlier }),
    // Suggested to someone else: theirs only once they accept.
    oneOff("t-duvet", CALDER, "Take the old duvet to the charity shop", "u-kofi", shiftDay(today, 3), { status: "proposed", proposedBy: ME }),
    oneOff("t-freezer", CALDER, "Defrost the freezer", "u-tomas", shiftDay(today, 1), { status: "declined", proposedBy: "u-bea" }),
    oneOff("t-print", BAKERY, "Pick up the framed print", ME, shiftDay(today, 1), { status: "proposed", proposedBy: "u-priya" }),
    oneOff("t-herbs", BAKERY, "Repot the herbs", ME, today),
  );

  // ---- offers: a task, and optionally what is given in return ----
  const sofa = { title: "Help me carry the old sofa to the tip", description: "Two-person job. I've booked the van." };
  const offerList: (Omit<Offer, "negotiations" | "disputes"> & Partial<Pick<Offer, "negotiations" | "disputes">>)[] = [
    // Two open, neither of them mine.
    { id: "o-1", householdId: CALDER, fromId: "u-tomas", title: "Organise the storage shelf", description: "Sort and tidy the hallway storage.", reward: "Movie night (my treat)", deadline: shiftDay(today, 2), createdAt: now - 5 * HOUR },
    { id: "o-2", householdId: CALDER, fromId: "u-bea", title: "Water my plants this weekend", description: "I'm away for two days. The ones on the hallway shelf and the kitchen sill.", reward: "Fresh pastries on Monday morning", deadline: shiftDay(today, 4), createdAt: now - 26 * HOUR },
    // One under way: I did the task, Amin says the reward has been given, and it waits for me to confirm.
    { id: "o-5", householdId: CALDER, fromId: "u-kofi", title: "Cover my kitchen reset after a late shift", description: "Surfaces, hob and floor.", reward: "Homemade biryani for dinner", createdAt: now - 6 * DAY, takenBy: ME, takenAt: now - 6 * DAY + HOUR, doneAt: now - 5 * DAY, deliveredAt: now - 1 * DAY },
    // Finished, with everything that happened along the way kept.
    {
      id: "o-10", householdId: CALDER, fromId: ME, ...sofa, reward: "Dinner at Lahore Kitchen", deadline: shiftDay(today, -4), createdAt: now - 12 * DAY, takenBy: "u-kofi", takenAt: now - 11 * DAY,
      doneAt: now - 5 * DAY, deliveredAt: now - 4 * DAY, receivedAt: now - 4 * DAY + HOUR, renegotiatedAt: now - 8 * DAY,
      negotiations: [
        { id: "n-10a", byId: ME, at: now - 10 * DAY, terms: { ...sofa, reward: "Lunch at Lahore Kitchen", deadline: shiftDay(today, -7) }, decision: "withdrawn", responderId: ME, decidedAt: now - 10 * DAY + HOUR },
        { id: "n-10b", byId: "u-kofi", at: now - 9 * DAY, terms: { ...sofa, reward: "Dinner at Lahore Kitchen", deadline: shiftDay(today, -4) }, decision: "accepted", responderId: ME, decidedAt: now - 8 * DAY },
      ],
    },
    {
      id: "o-11", householdId: CALDER, fromId: "u-bea", title: "Wait in for the boiler engineer", reward: "A bottle of the good olive oil", createdAt: now - 16 * DAY, takenBy: "u-tomas", takenAt: now - 15 * DAY, doneAt: now - 12 * DAY,
      deliveredAt: now - 8 * DAY, receivedAt: now - 8 * DAY + HOUR, receiptRefusedAt: now - 10 * DAY,
      disputes: [
        {
          id: "d-11", openedBy: "u-tomas", openedAt: now - 10 * DAY, reason: "notReceived",
          responses: [{ userId: "u-bea", at: now - 10 * DAY + HOUR, outcome: "received" }, { userId: "u-tomas", at: now - 9 * DAY, outcome: "giveAgain" }, { userId: "u-bea", at: now - 9 * DAY + HOUR, outcome: "giveAgain" }],
          resolvedAt: now - 9 * DAY + HOUR, outcome: "giveAgain",
        },
      ],
    },
    { id: "o-6", householdId: CALDER, fromId: "u-kofi", title: "Collect my parcel from the depot", reward: "A lift to the station on Friday", createdAt: now - 14 * DAY, takenBy: ME, takenAt: now - 14 * DAY + HOUR, doneAt: now - 13 * DAY, deliveredAt: now - 11 * DAY, receivedAt: now - 11 * DAY },
    { id: "o-7", householdId: CALDER, fromId: ME, title: "Hoover the stairs for me this Sunday", reward: "Cinema ticket, my treat", createdAt: now - 17 * DAY, takenBy: "u-bea", takenAt: now - 17 * DAY + HOUR, doneAt: now - 16 * DAY, deliveredAt: now - 14 * DAY, receivedAt: now - 14 * DAY },
    { id: "o-3", householdId: CALDER, fromId: "u-tomas", title: "Swap bins week with me", createdAt: now - 20 * DAY, takenBy: "u-bea", takenAt: now - 19 * DAY, doneAt: now - 18 * DAY },
    { id: "o-8", householdId: BAKERY, fromId: "u-priya", title: "Do the big shop for me this weekend", reward: "Breakfast in bed on Sunday", deadline: shiftDay(today, 3), createdAt: now - 20 * HOUR },
  ];

  // ---- promises: a factual record of where each one stands ----
  const promiseList: (Omit<Commitment, "events"> & { events?: CommitmentEvent[] })[] = [
    { id: "c-1", householdId: CALDER, userId: ME, text: "Call the landlord about the damp patch", due: today, createdAt: now - 3 * DAY },
    { id: "c-2", householdId: CALDER, userId: ME, text: "Fix the wobbly shelf in the hallway", due: shiftDay(today, 2), createdAt: now - 2 * DAY },
    { id: "c-3", householdId: CALDER, userId: "u-tomas", text: "Replace the bulb on the landing", due: shiftDay(today, -1), createdAt: now - 6 * DAY },
    // Amin asks for a new day: it waits for someone else in the house to agree.
    { id: "c-5", householdId: CALDER, userId: "u-kofi", text: "Deep clean the extractor fan", due: shiftDay(today, 1), createdAt: now - 4 * DAY, renegotiation: { due: shiftDay(today, 8), at: now - 6 * HOUR }, events: [{ at: now - 6 * HOUR, byId: "u-kofi", kind: "newDayRequested", due: shiftDay(today, 8) }] },
    { id: "c-12", householdId: CALDER, userId: "u-bea", text: "Get the hallway light fixed", due: shiftDay(today, 5), originalDue: shiftDay(today, -2), renegotiatedAt: now - 3 * DAY, createdAt: now - 9 * DAY },
    // A disagreement between Amin and Tom; nobody else can settle it for them.
    { id: "c-13", householdId: CALDER, userId: "u-kofi", text: "Return the borrowed drill to next door", due: shiftDay(today, -3), createdAt: now - 8 * DAY, keptAt: now - 2 * DAY, disputedAt: now - 1 * DAY, disputedBy: "u-tomas", events: [{ at: now - 2 * DAY, byId: "u-kofi", kind: "kept" }, { at: now - 1 * DAY, byId: "u-tomas", kind: "disputed" }] },
    { id: "c-4", householdId: CALDER, userId: "u-bea", text: "Pay my share of the broadband", due: shiftDay(today, -3), createdAt: now - 8 * DAY, keptAt: now - 4 * DAY },
    { id: "c-6", householdId: CALDER, userId: "u-kofi", text: "Bring the spare key back from work", due: shiftDay(today, -6), createdAt: now - 10 * DAY, keptAt: now - 7 * DAY },
    { id: "c-7", householdId: CALDER, userId: ME, text: "Book the chimney sweep", due: shiftDay(today, -9), createdAt: now - 15 * DAY, keptAt: now - 10 * DAY },
    { id: "c-9", householdId: CALDER, userId: "u-tomas", text: "Move my boxes out of the cupboard", due: shiftDay(today, -12), createdAt: now - 19 * DAY, missedAt: now - 10 * DAY },
    { id: "c-10", householdId: CALDER, userId: "u-bea", text: "Order new bin bags and sponges", due: shiftDay(today, -16), createdAt: now - 21 * DAY, keptAt: now - 17 * DAY },
    { id: "c-11", householdId: BAKERY, userId: ME, text: "Book the car in for its MOT", due: shiftDay(today, 1), createdAt: now - 2 * DAY },
  ];

  // ---- recognition ----
  const thanks: Thanks[] = [
    { id: "k-1", householdId: CALDER, fromId: "u-bea", toId: ME, message: "Thanks for handling the bins yesterday!", at: now - 2 * HOUR },
    { id: "k-2", householdId: CALDER, fromId: "u-kofi", toId: "u-tomas", message: "You swept the step in the rain when it wasn't even your turn.", at: now - 1 * DAY - 3 * HOUR },
    { id: "k-3", householdId: CALDER, fromId: ME, toId: "u-bea", message: "The hallway has never looked this good.", at: now - 3 * DAY },
    { id: "k-4", householdId: CALDER, fromId: "u-tomas", toId: "u-kofi", message: "Dinner for four, and you washed up.", at: now - 5 * DAY },
    { id: "k-5", householdId: CALDER, fromId: "u-bea", toId: "u-kofi", message: "Thanks for sorting the fridge shelves out.", at: now - 8 * DAY },
    { id: "k-6", householdId: CALDER, fromId: "u-tomas", toId: ME, message: "You fixed the bike rack. I owe you.", at: now - 11 * DAY },
    { id: "k-7", householdId: CALDER, fromId: ME, toId: "u-tomas", message: "For being quiet as a mouse after nights.", at: now - 15 * DAY },
    { id: "k-8", householdId: BAKERY, fromId: "u-priya", toId: ME, message: "For cooking all week while I had deadlines.", at: now - 4 * DAY },
  ];

  // ---- agreements: the current version, every earlier one, and who approved what ----
  const calderClauses = [
    { id: "cl-1", title: "Shared spaces", body: "Kitchen, living room and hallway are left the way you'd want to find them. Washing-up is done the same day, and nothing lives on the stairs." },
    { id: "cl-2", title: "Responsibilities", body: "What needs doing is in HOMEBASE, shared so that everyone carries a fair part. Anyone can suggest a responsibility; it is yours only once you accept it. If you can't do your turn, ask someone to take it before the day, not after." },
    { id: "cl-3", title: "Respect & communication", body: "Quiet from eleven at night to seven in the morning. A heads-up the day before guests stay over. If something bothers you, raise it within two days, in person and kindly. House catch-up on the first Sunday of the month." },
    { id: "cl-4", title: "Offers & rewards", body: "Offers are voluntary. Once one is accepted, the task and what is given in return are kept as agreed, and change only if both people agree. Nobody keeps score." },
  ];
  const everyone = [ME, "u-tomas", "u-bea", "u-kofi"];
  const agreements: Agreement[] = [
    {
      householdId: CALDER,
      version: 3,
      updatedAt: now - 12 * DAY,
      clauses: calderClauses,
      proposalId: "p-3",
      history: [
        { version: 1, clauses: calderClauses.slice(0, 2), adoptedAt: now - 95 * DAY },
        { version: 2, clauses: calderClauses.slice(0, 3), adoptedAt: now - 60 * DAY, proposalId: "p-1" },
      ],
      signatures: [
        ...everyone.map((userId, i) => ({ userId, version: 1, at: now - (95 - i) * DAY })),
        ...everyone.map((userId, i) => ({ userId, version: 2, at: now - 60 * DAY - (3 - i) * HOUR })),
        ...everyone.map((userId, i) => ({ userId, version: 3, at: now - 12 * DAY - (3 - i) * HOUR })),
      ],
    },
    {
      householdId: BAKERY,
      version: 1,
      updatedAt: now - 6 * DAY,
      clauses: [
        { id: "cl-b1", title: "Sharing it fairly", body: "Cooking and laundry go turn and turn about. If one of us has a heavy week, we say so and swap, rather than letting it slide." },
        { id: "cl-b2", title: "Money", body: "Rent and bills come out of the joint account. Anything over fifty pounds for the flat, we talk about first." },
        { id: "cl-b3", title: "Time to ourselves", body: "One evening a week each with no plans and no questions asked." },
      ],
      history: [],
      signatures: [{ userId: "u-priya", version: 1, at: now - 6 * DAY }],
    },
    { householdId: FENWICK, version: 1, updatedAt: now - 600 * DAY, clauses: [], history: [], signatures: [] },
  ];

  const votes = (ids: string[], from: number) => ids.map((userId, i) => ({ userId, approve: true, at: from + i * HOUR }));
  const proposals: Proposal[] = [
    { id: "p-1", householdId: CALDER, fromId: ME, title: "Respect & communication", body: calderClauses[2].body, createdAt: now - 61 * DAY, votes: votes(["u-tomas", "u-bea", "u-kofi"], now - 61 * DAY + HOUR), status: "approved", closedAt: now - 60 * DAY, resultVersion: 2 },
    { id: "p-3", householdId: CALDER, fromId: "u-bea", title: "Offers & rewards", body: calderClauses[3].body, createdAt: now - 13 * DAY, votes: votes([ME, "u-tomas", "u-kofi"], now - 13 * DAY + HOUR), status: "approved", closedAt: now - 12 * DAY, resultVersion: 3 },
    { id: "p-4", householdId: CALDER, fromId: "u-kofi", title: "Streaming", body: "One streaming service is paid for from the house pot, and we take turns choosing which.", createdAt: now - 22 * DAY, votes: [{ userId: "u-bea", approve: true, at: now - 21 * DAY }, { userId: "u-tomas", approve: false, at: now - 20 * DAY }], status: "rejected", closedAt: now - 20 * DAY },
    // Mine, still waiting for Amin: nothing in the agreement changes until everyone else has approved.
    { id: "p-6", householdId: CALDER, fromId: ME, title: "Bikes", body: "Bikes live in the shed, not the hallway. One bike each on the wall rack if it's raining.", createdAt: now - 2 * DAY, votes: votes(["u-bea", "u-tomas"], now - 2 * DAY + 2 * HOUR), status: "open" },
    { id: "p-b1", householdId: BAKERY, fromId: "u-priya", title: "Phones away at dinner", body: "When we eat together, phones stay in the other room.", createdAt: now - 1 * DAY, votes: [], status: "open" },
  ];

  // Every accepted offer keeps the terms as they were accepted; every promise has its history.
  const offers: Offer[] = offerList.map((o) => {
    const first = o.negotiations?.find((n) => n.decision === "accepted");
    const accepted = first ? { title: o.title, description: o.description, reward: "Dinner at Lahore Kitchen", deadline: shiftDay(today, -7) } : { title: o.title, description: o.description, reward: o.reward, deadline: o.deadline };
    return { ...o, acceptedTerms: o.takenBy ? accepted : undefined, negotiations: o.negotiations ?? [], disputes: o.disputes ?? [] };
  });
  const commitments: Commitment[] = promiseList.map((c) => ({
    ...c,
    events:
      c.events ??
      [
        ...(c.renegotiatedAt ? [{ at: c.renegotiatedAt - HOUR, byId: c.userId, kind: "newDayRequested" as const, due: c.due }, { at: c.renegotiatedAt, byId: c.userId === ME ? "u-bea" : ME, kind: "newDayAgreed" as const, due: c.due }] : []),
        ...(c.keptAt ? [{ at: c.keptAt, byId: c.userId, kind: "kept" as const }] : []),
        ...(c.missedAt ? [{ at: c.missedAt, byId: c.userId, kind: "missed" as const }] : []),
      ],
  }));
  // The coming days are made from the templates exactly as they are on any later launch.
  const state: State = materialise({ v: 5, meId: ME, activeHouseholdId: CALDER, users, households, memberships, templates, tasks, taskChanges: [], offers, offerMarks: [], commitments, thanks, agreements, proposals }, today);
  const nextHall = state.tasks.find((t) => t.templateId === "r-hall" && t.day > today);
  return {
    ...state,
    // Aisha has asked me to take a hallway turn. It is still hers until I answer.
    taskChanges: nextHall
      ? [{ id: "ch-hall", householdId: CALDER, taskId: nextHall.id, kind: "handover", requesterId: nextHall.assigneeId, fromAssigneeId: nextHall.assigneeId, fromDay: nextHall.day, toAssigneeId: ME, toDay: nextHall.day, requestedAt: now - 3 * HOUR }]
      : [],
  };
}
