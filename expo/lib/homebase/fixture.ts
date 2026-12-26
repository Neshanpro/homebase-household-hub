import { dayKey, keyToDate, materialise, occursOn, shiftDay } from "./logic";
import type { Agreement, Commitment, CommitmentEvent, Membership, Offer, Proposal, Repeat, State, Task, Template, Thanks } from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export const ME = "u-asha";
export const CALDER = "h-calder";
export const BAKERY = "h-bakery";
export const FENWICK = "h-fenwick";

// A small, repeatable spread so the example past has off days in the same places every launch.
const skip = (a: number, b: number) => (a * 31 + b * 17 + a * b * 7) % 11 === 3;

/** The household the rule tests run against. Kept apart from the app's examples so those can change freely. */
export function seed(now: number = Date.now()): State {
  const today = dayKey(now);
  const at = (offset: number, hour: number) => {
    const d = keyToDate(shiftDay(today, offset));
    d.setHours(hour, 10, 0, 0);
    return d.getTime();
  };

  const users = [
    { id: ME, name: "Asha Verma", initials: "AV", color: "#9DB2EE", about: "Early riser, makes too much dal, owns the good screwdriver set.", since: now - 640 * DAY },
    { id: "u-tomas", name: "Tomás Reyes", initials: "TR", color: "#E8BE7E", about: "Night shifts at the hospital most weeks. Bike in the hallway is mine, sorry.", since: now - 410 * DAY },
    { id: "u-bea", name: "Bea Lindholm", initials: "BL", color: "#DDA6C6", about: "Works from the back room. Will always water your plants.", since: now - 300 * DAY },
    { id: "u-kofi", name: "Kofi Mensah", initials: "KM", color: "#8FCDB4", about: "Chef, so rarely home for dinner and never short of leftovers.", since: now - 190 * DAY },
    { id: "u-priya", name: "Priya Nair", initials: "PN", color: "#BFB0EA", about: "Asha's partner. Illustrator, works from the flat above the old bakery.", since: now - 500 * DAY },
    { id: "u-lena", name: "Lena Fischer", initials: "LF", color: "#B7C68A", about: "Still at Fenwick Road.", since: now - 700 * DAY },
  ];

  const households = [
    { id: CALDER, name: "Calder Street", number: "14", inviteCode: "CALD-7QK", createdAt: now - 290 * DAY },
    { id: BAKERY, name: "The Old Bakery", number: "2", inviteCode: "BAKE-M4T", createdAt: now - 120 * DAY },
    { id: FENWICK, name: "Fenwick Road", number: "9", inviteCode: "FENW-92L", createdAt: now - 640 * DAY },
  ];

  // Availability is a level only. Nothing says why.
  const memberships: Membership[] = [
    { id: "m-1", userId: ME, householdId: CALDER, role: "admin", joinedAt: now - 290 * DAY, availability: "usual" },
    { id: "m-2", userId: "u-tomas", householdId: CALDER, role: "member", joinedAt: now - 288 * DAY, availability: "limited" },
    { id: "m-3", userId: "u-bea", householdId: CALDER, role: "admin", joinedAt: now - 250 * DAY, availability: "more" },
    { id: "m-4", userId: "u-kofi", householdId: CALDER, role: "member", joinedAt: now - 96 * DAY, availability: "usual", adjustment: { level: "limited", until: shiftDay(today, 5) } },
    { id: "m-5", userId: "u-priya", householdId: BAKERY, role: "admin", joinedAt: now - 120 * DAY, availability: "usual" },
    { id: "m-6", userId: ME, householdId: BAKERY, role: "member", joinedAt: now - 60 * DAY },
    { id: "m-8", userId: "u-lena", householdId: FENWICK, role: "admin", joinedAt: now - 640 * DAY },
    { id: "m-9", userId: ME, householdId: FENWICK, role: "member", joinedAt: now - 640 * DAY, leftAt: now - 292 * DAY },
  ];

  // ---- repeating responsibilities: the pattern, kept apart from the dated tasks made from it ----
  const START = shiftDay(today, -28);
  const yesterday = shiftDay(today, -1);
  /** The first day on or after `from` that falls on `weekday` (0 = Sunday). */
  const onOrAfter = (from: string, weekday: number) => shiftDay(from, (weekday - keyToDate(from).getDay() + 7) % 7);
  const tpl = (id: string, householdId: string, title: string, symbol: string, assigneeId: string, proposedBy: string, repeat: Repeat, startDay = START): Template => ({
    id, householdId, title, symbol, assigneeId, proposedBy, repeat, startDay, status: "agreed", through: yesterday, createdAt: now - 28 * DAY,
  });
  const agreedTemplates: Template[] = [
    tpl("r-kitchen-a", CALDER, "Kitchen reset", "fork.knife", ME, ME, { kind: "weekdays", weekdays: [1, 4] }),
    tpl("r-kitchen-t", CALDER, "Kitchen reset", "fork.knife", "u-tomas", "u-tomas", { kind: "weekdays", weekdays: [2, 5] }),
    tpl("r-kitchen-b", CALDER, "Kitchen reset", "fork.knife", "u-bea", "u-bea", { kind: "weekdays", weekdays: [3, 6] }),
    tpl("r-kitchen-k", CALDER, "Kitchen reset", "fork.knife", "u-kofi", "u-kofi", { kind: "weekdays", weekdays: [0] }),
    tpl("r-bins", CALDER, "Bins out", "trash", ME, "u-bea", { kind: "weekly" }, onOrAfter(START, 4)),
    tpl("r-recycling", CALDER, "Recycling to the kerb", "arrow.triangle.2.circlepath", "u-tomas", ME, { kind: "weekly" }, onOrAfter(START, 1)),
    tpl("r-hall", CALDER, "Hallway and stairs", "house", "u-bea", "u-bea", { kind: "weekly" }, onOrAfter(START, 0)),
    tpl("r-plants", CALDER, "Water the plants", "leaf", ME, ME, { kind: "weekdays", weekdays: [3, 0] }),
    tpl("r-bath-k", CALDER, "Bathroom clean", "drop", "u-kofi", "u-tomas", { kind: "interval", every: 2, unit: "week" }, onOrAfter(START, 6)),
    tpl("r-bath-t", CALDER, "Bathroom clean", "drop", "u-tomas", "u-tomas", { kind: "interval", every: 2, unit: "week" }, shiftDay(onOrAfter(START, 6), 7)),
    tpl("r-shop", CALDER, "Shared shop", "cart", "u-tomas", "u-kofi", { kind: "weekly" }, onOrAfter(START, 6)),
    // A home of two: the same rules work for a couple as for a flat-share.
    tpl("r-cook-a", BAKERY, "Cook dinner", "fork.knife", ME, ME, { kind: "weekdays", weekdays: [1, 3, 5] }),
    tpl("r-cook-p", BAKERY, "Cook dinner", "fork.knife", "u-priya", "u-priya", { kind: "weekdays", weekdays: [2, 4, 6] }),
    tpl("r-laundry", BAKERY, "Laundry", "drop", "u-priya", "u-priya", { kind: "weekly" }, onOrAfter(START, 0)),
    tpl("r-bedding", BAKERY, "Change the bedding", "house", ME, "u-priya", { kind: "interval", every: 2, unit: "week" }, onOrAfter(START, 6)),
  ];
  const templates: Template[] = [
    ...agreedTemplates,
    // Proposed for someone else: nothing is scheduled until they agree.
    { id: "r-post", householdId: CALDER, title: "Sort the post and parcels", symbol: "checklist", assigneeId: ME, proposedBy: "u-tomas", repeat: { kind: "weekly" }, startDay: onOrAfter(shiftDay(today, 1), 5), status: "proposed", createdAt: now - 7 * HOUR },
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
    oneOff("t-kettle", CALDER, "Descale the kettle", ME, today, { doneAt: earlier, appreciatedBy: ["u-bea"] }),
    oneOff("t-fridge", CALDER, "Wipe down the fridge shelves", ME, today),
    oneOff("t-glass", CALDER, "Glass to the bottle bank", "u-tomas", today, { doneAt: earlier }),
    oneOff("t-step", CALDER, "Sweep the front step", "u-bea", today),
    // Suggested to someone else: theirs only once they accept.
    oneOff("t-meter", CALDER, "Let the meter reader in", ME, shiftDay(today, 2), { status: "proposed", proposedBy: "u-kofi" }),
    oneOff("t-duvet", CALDER, "Take the old duvet to the charity shop", "u-kofi", shiftDay(today, 3), { status: "proposed", proposedBy: ME }),
    oneOff("t-freezer", CALDER, "Defrost the freezer", "u-tomas", shiftDay(today, 1), { status: "declined", proposedBy: "u-bea" }),
    oneOff("t-print", BAKERY, "Pick up the framed print", ME, shiftDay(today, 1), { status: "proposed", proposedBy: "u-priya" }),
    oneOff("t-herbs", BAKERY, "Repot the herbs", ME, today),
  );

  // ---- offers: a task, and optionally what is given in return ----
  const offerList: (Omit<Offer, "negotiations" | "disputes"> & Partial<Pick<Offer, "negotiations" | "disputes">>)[] = [
    { id: "o-1", householdId: CALDER, fromId: "u-kofi", title: "Cover my bathroom clean this Saturday", description: "The fortnightly one: bath, sink and floor. About forty minutes.", reward: "Short rib from the restaurant for your dinner", deadline: onOrAfter(today, 6), createdAt: now - 5 * HOUR },
    { id: "o-2", householdId: CALDER, fromId: "u-bea", title: "Wait in for the boiler engineer", description: "They've given a window of eight to twelve.", reward: "I'll cook for you that evening", deadline: onOrAfter(shiftDay(today, 1), 2), createdAt: now - 26 * HOUR },
    { id: "o-3", householdId: CALDER, fromId: "u-tomas", title: "Swap bins week with me", createdAt: now - 2 * DAY },
    { id: "o-9", householdId: CALDER, fromId: "u-bea", title: "Help me move the bookcase upstairs", reward: "You choose Friday's film", deadline: shiftDay(today, 3), createdAt: now - 2 * DAY, takenBy: ME, takenAt: now - 40 * HOUR },
    {
      id: "o-10", householdId: CALDER, fromId: ME, title: "Help me carry the old sofa to the tip", description: "Two-person job. I've booked the van.", reward: "Dinner at Lahore Kitchen", deadline: shiftDay(today, 2), createdAt: now - 3 * DAY, takenBy: "u-kofi", takenAt: now - 2 * DAY,
      negotiations: [
        // An earlier ask I withdrew, then Kofi's, still waiting for my answer.
        { id: "n-10a", byId: ME, at: now - 30 * HOUR, terms: { title: "Help me carry the old sofa to the tip", description: "Two-person job. I've booked the van.", reward: "Lunch at Lahore Kitchen", deadline: shiftDay(today, 2) }, decision: "withdrawn", responderId: ME, decidedAt: now - 29 * HOUR },
        { id: "n-10b", byId: "u-kofi", at: now - 4 * HOUR, terms: { title: "Help me carry the old sofa to the tip", description: "Two-person job. I've booked the van.", reward: "Dinner at Lahore Kitchen", deadline: shiftDay(today, 6) } },
      ],
    },
    { id: "o-4", householdId: CALDER, fromId: ME, title: "Take my recycling run on Monday", reward: "A coffee from Dario's", createdAt: now - 4 * DAY, takenBy: "u-tomas", takenAt: now - 3 * DAY, doneAt: now - 1 * DAY },
    { id: "o-5", householdId: CALDER, fromId: "u-tomas", title: "Do my kitchen reset after night shift", reward: "Pastries on Saturday morning", createdAt: now - 9 * DAY, takenBy: ME, takenAt: now - 9 * DAY + HOUR, doneAt: now - 8 * DAY, deliveredAt: now - 1 * DAY },
    {
      id: "o-11", householdId: CALDER, fromId: "u-bea", title: "Water my plants while I'm away", reward: "A bottle of the good olive oil", createdAt: now - 12 * DAY, takenBy: "u-tomas", takenAt: now - 11 * DAY, doneAt: now - 5 * DAY,
      deliveredAt: now - 3 * DAY, receiptRefusedAt: now - 2 * DAY,
      disputes: [{ id: "d-11", openedBy: "u-tomas", openedAt: now - 2 * DAY, reason: "notReceived", responses: [{ userId: "u-bea", at: now - 1 * DAY, outcome: "received" }] }],
    },
    { id: "o-6", householdId: CALDER, fromId: "u-kofi", title: "Collect my parcel from the depot", reward: "A lift to the station on Friday", createdAt: now - 14 * DAY, takenBy: ME, takenAt: now - 14 * DAY + HOUR, doneAt: now - 13 * DAY, deliveredAt: now - 11 * DAY, receivedAt: now - 11 * DAY },
    { id: "o-7", householdId: CALDER, fromId: ME, title: "Hoover the stairs for me this Sunday", reward: "Cinema ticket, my treat", createdAt: now - 17 * DAY, takenBy: "u-bea", takenAt: now - 17 * DAY + HOUR, doneAt: now - 16 * DAY, deliveredAt: now - 14 * DAY, receivedAt: now - 14 * DAY },
    { id: "o-8", householdId: BAKERY, fromId: "u-priya", title: "Do the big shop for me this weekend", reward: "Breakfast in bed on Sunday", deadline: onOrAfter(today, 0), createdAt: now - 20 * HOUR },
  ];

  // ---- promises: a factual record of where each one stands ----
  const promiseList: (Omit<Commitment, "events"> & { events?: CommitmentEvent[] })[] = [
    { id: "c-1", householdId: CALDER, userId: ME, text: "Call the landlord about the damp patch", due: today, createdAt: now - 3 * DAY },
    { id: "c-2", householdId: CALDER, userId: ME, text: "Fix the wobbly shelf in the hallway", due: shiftDay(today, 2), createdAt: now - 2 * DAY },
    { id: "c-3", householdId: CALDER, userId: "u-tomas", text: "Replace the bulb on the landing", due: shiftDay(today, -1), createdAt: now - 6 * DAY },
    { id: "c-5", householdId: CALDER, userId: "u-kofi", text: "Deep clean the extractor fan", due: shiftDay(today, 1), createdAt: now - 4 * DAY, renegotiation: { due: shiftDay(today, 8), at: now - 6 * HOUR }, events: [{ at: now - 6 * HOUR, byId: "u-kofi", kind: "newDayRequested", due: shiftDay(today, 8) }] },
    { id: "c-12", householdId: CALDER, userId: "u-bea", text: "Get the hallway light fixed", due: shiftDay(today, 5), originalDue: shiftDay(today, -2), renegotiatedAt: now - 3 * DAY, createdAt: now - 9 * DAY },
    { id: "c-13", householdId: CALDER, userId: "u-kofi", text: "Return the borrowed drill to next door", due: shiftDay(today, -3), createdAt: now - 8 * DAY, keptAt: now - 2 * DAY, disputedAt: now - 1 * DAY, disputedBy: "u-tomas", events: [{ at: now - 2 * DAY, byId: "u-kofi", kind: "kept" }, { at: now - 1 * DAY, byId: "u-tomas", kind: "disputed" }] },
    { id: "c-4", householdId: CALDER, userId: "u-bea", text: "Pay my share of the broadband", due: shiftDay(today, -3), createdAt: now - 8 * DAY, keptAt: now - 4 * DAY },
    { id: "c-6", householdId: CALDER, userId: "u-kofi", text: "Bring the spare key back from work", due: shiftDay(today, -6), createdAt: now - 10 * DAY, keptAt: now - 7 * DAY },
    { id: "c-7", householdId: CALDER, userId: ME, text: "Book the chimney sweep", due: shiftDay(today, -9), createdAt: now - 15 * DAY, keptAt: now - 10 * DAY },
    { id: "c-8", householdId: CALDER, userId: ME, text: "Sort the meter reading", due: shiftDay(today, -14), createdAt: now - 20 * DAY, keptAt: now - 14 * DAY },
    { id: "c-9", householdId: CALDER, userId: "u-tomas", text: "Move my boxes out of the cupboard", due: shiftDay(today, -12), createdAt: now - 19 * DAY, missedAt: now - 10 * DAY },
    { id: "c-10", householdId: CALDER, userId: "u-bea", text: "Order new bin bags and sponges", due: shiftDay(today, -16), createdAt: now - 21 * DAY, keptAt: now - 17 * DAY },
    { id: "c-11", householdId: BAKERY, userId: ME, text: "Book the car in for its MOT", due: shiftDay(today, 1), createdAt: now - 2 * DAY },
  ];

  // ---- recognition ----
  const thanks: Thanks[] = [
    { id: "k-1", householdId: CALDER, fromId: "u-bea", toId: ME, message: "For waiting in for the plumber while the rest of us were at work.", at: now - 2 * HOUR },
    { id: "k-2", householdId: CALDER, fromId: "u-kofi", toId: "u-tomas", message: "Took the bins out in the rain when it wasn't even your week.", at: now - 1 * DAY - 3 * HOUR },
    { id: "k-3", householdId: CALDER, fromId: ME, toId: "u-bea", message: "The hallway has never looked this good.", at: now - 3 * DAY },
    { id: "k-4", householdId: CALDER, fromId: "u-tomas", toId: "u-kofi", message: "Sunday roast for four, and you washed up.", at: now - 5 * DAY },
    { id: "k-5", householdId: CALDER, fromId: "u-bea", toId: "u-kofi", message: "Thanks for sorting the fridge shelves out.", at: now - 8 * DAY },
    { id: "k-6", householdId: CALDER, fromId: "u-tomas", toId: ME, message: "You fixed the bike rack. I owe you.", at: now - 11 * DAY },
    { id: "k-7", householdId: CALDER, fromId: ME, toId: "u-tomas", message: "For being quiet as a mouse after nights.", at: now - 15 * DAY },
    { id: "k-8", householdId: BAKERY, fromId: "u-priya", toId: ME, message: "For cooking all week while I had deadlines.", at: now - 4 * DAY },
  ];

  // ---- agreements: the current version, every earlier one, and who approved what ----
  const calderClauses = [
    { id: "cl-1", title: "Shared spaces", body: "Kitchen, living room and hallway are left the way you'd want to find them. Washing-up is done the same day." },
    { id: "cl-2", title: "Quiet hours", body: "Eleven at night to seven in the morning, Sunday to Thursday. Tomás sleeps days after night shifts, so headphones before two." },
    { id: "cl-3", title: "Guests", body: "A heads-up in the house chat the day before. Up to three nights in a row; longer than that, ask everyone first." },
    { id: "cl-4", title: "Bills and money", body: "Rent and bills are split four ways and paid by the first of the month. Shared shop comes out of the house pot." },
    { id: "cl-5", title: "Cleaning and the rota", body: "The rota is in HOMEBASE. If you can't do your turn, put it up as an offer before the day, not after." },
    { id: "cl-6", title: "Food and shared things", body: "Top shelf of the fridge is shared. Anything with a name on it is not. Replace what you finish." },
    { id: "cl-7", title: "Sorting things out", body: "Raise it within two days, in person. House meeting on the first Sunday of the month, half an hour, no phones." },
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
        { version: 1, clauses: calderClauses.slice(0, 5), adoptedAt: now - 95 * DAY },
        { version: 2, clauses: calderClauses.slice(0, 6), adoptedAt: now - 60 * DAY, proposalId: "p-1" },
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

  const votes = (ids: string[], at: number) => ids.map((userId, i) => ({ userId, approve: true, at: at + i * HOUR }));
  const proposals: Proposal[] = [
    { id: "p-1", householdId: CALDER, fromId: ME, title: "Food and shared things", body: calderClauses[5].body, createdAt: now - 61 * DAY, votes: votes(["u-tomas", "u-bea", "u-kofi"], now - 61 * DAY + HOUR), status: "approved", closedAt: now - 60 * DAY, resultVersion: 2 },
    { id: "p-3", householdId: CALDER, fromId: "u-bea", title: "Sorting things out", body: calderClauses[6].body, createdAt: now - 13 * DAY, votes: votes([ME, "u-tomas", "u-kofi"], now - 13 * DAY + HOUR), status: "approved", closedAt: now - 12 * DAY, resultVersion: 3 },
    { id: "p-4", householdId: CALDER, fromId: "u-kofi", title: "Streaming", body: "One streaming service is paid for from the house pot, and we take turns choosing which.", createdAt: now - 22 * DAY, votes: [{ userId: "u-bea", approve: true, at: now - 21 * DAY }, { userId: "u-tomas", approve: false, at: now - 20 * DAY }], status: "rejected", closedAt: now - 20 * DAY },
    { id: "p-5", householdId: CALDER, fromId: "u-tomas", clauseId: "cl-2", title: "Quiet hours", body: "Ten at night to seven in the morning, every night. Tomás sleeps days after night shifts, so headphones before two.", createdAt: now - 20 * HOUR, votes: [{ userId: "u-bea", approve: true, at: now - 9 * HOUR }], status: "open" },
    { id: "p-6", householdId: CALDER, fromId: ME, title: "Bikes", body: "Bikes live in the shed, not the hallway. One bike each on the wall rack if it's raining.", createdAt: now - 2 * DAY, votes: votes(["u-bea", "u-tomas"], now - 2 * DAY + 2 * HOUR), status: "open" },
    { id: "p-b1", householdId: BAKERY, fromId: "u-priya", title: "Phones away at dinner", body: "When we eat together, phones stay in the other room.", createdAt: now - 1 * DAY, votes: [], status: "open" },
  ];

  // Every accepted offer keeps the terms as they were accepted; every promise has its history.
  const offers: Offer[] = offerList.map((o) => ({ ...o, acceptedTerms: o.takenBy ? { title: o.title, description: o.description, reward: o.reward, deadline: o.deadline } : undefined, negotiations: o.negotiations ?? [], disputes: o.disputes ?? [] }));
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
  let state: State = { v: 5, offerMarks: [], meId: ME, activeHouseholdId: CALDER, users, households, memberships, templates, tasks, taskChanges: [], offers, commitments, thanks, agreements, proposals };
  // The coming days are made from the templates exactly as they are on any later launch.
  state = materialise(state, today);
  const nextHall = state.tasks.find((t) => t.templateId === "r-hall" && t.day > today);
  return {
    ...state,
    // Bea has asked me to take a hallway turn. It is still hers until I answer.
    taskChanges: nextHall
      ? [{ id: "ch-hall", householdId: CALDER, taskId: nextHall.id, kind: "handover", requesterId: nextHall.assigneeId, fromAssigneeId: nextHall.assigneeId, fromDay: nextHall.day, toAssigneeId: ME, toDay: nextHall.day, requestedAt: now - 3 * HOUR }]
      : [],
    tasks: state.tasks.map((t, i) => {
      // Today is already under way for the others; someone has asked to hand a turn over.
      if (t.day === today && t.templateId && t.assigneeId !== ME && i % 2 === 0) return { ...t, doneAt: earlier };
      return t;
    }),
  };
}
