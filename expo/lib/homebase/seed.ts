import { dayKey, keyToDate, shiftDay } from "./logic";
import type { Commitment, Offer, State, Task, Thanks } from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export const ME = "u-asha";
export const CALDER = "h-calder";
export const BAKERY = "h-bakery";
export const FENWICK = "h-fenwick";

// A small, repeatable spread so the example past has off days in the same places every launch.
const skip = (a: number, b: number) => (a * 31 + b * 17 + a * b * 7) % 11 === 3;

/** Example data for the first prototype: three weeks of a shared house, with today already under way. */
export function seed(now: number = Date.now()): State {
  const today = dayKey(now);
  const at = (offset: number, hour: number) => {
    const d = keyToDate(shiftDay(today, offset));
    d.setHours(hour, 10, 0, 0);
    return d.getTime();
  };

  const users = [
    { id: ME, name: "Asha Verma", initials: "AV", color: "#6FA3C7", about: "Early riser, makes too much dal, owns the good screwdriver set.", since: now - 640 * DAY },
    { id: "u-tomas", name: "Tomás Reyes", initials: "TR", color: "#C9A04A", about: "Night shifts at the hospital most weeks. Bike in the hallway is mine, sorry.", since: now - 410 * DAY },
    { id: "u-bea", name: "Bea Lindholm", initials: "BL", color: "#B985B4", about: "Works from the back room. Will always water your plants.", since: now - 300 * DAY },
    { id: "u-kofi", name: "Kofi Mensah", initials: "KM", color: "#6DAE92", about: "Chef, so rarely home for dinner and never short of leftovers.", since: now - 190 * DAY },
    { id: "u-priya", name: "Priya Nair", initials: "PN", color: "#8696D4", about: "Studio upstairs at the Bakery.", since: now - 500 * DAY },
    { id: "u-jonas", name: "Jonas Weber", initials: "JW", color: "#CC8872", about: "Keeps the Bakery's van running.", since: now - 220 * DAY },
    { id: "u-lena", name: "Lena Fischer", initials: "LF", color: "#97AA63", about: "Still at Fenwick Road.", since: now - 700 * DAY },
  ];

  const households = [
    { id: CALDER, name: "Calder Street", number: "14", inviteCode: "CALD-7QK", createdAt: now - 290 * DAY },
    { id: BAKERY, name: "The Old Bakery", number: "2", inviteCode: "BAKE-M4T", createdAt: now - 120 * DAY },
    { id: FENWICK, name: "Fenwick Road", number: "9", inviteCode: "FENW-92L", createdAt: now - 640 * DAY },
  ];

  const memberships = [
    { id: "m-1", userId: ME, householdId: CALDER, role: "admin" as const, joinedAt: now - 290 * DAY },
    { id: "m-2", userId: "u-tomas", householdId: CALDER, role: "member" as const, joinedAt: now - 288 * DAY },
    { id: "m-3", userId: "u-bea", householdId: CALDER, role: "admin" as const, joinedAt: now - 250 * DAY },
    { id: "m-4", userId: "u-kofi", householdId: CALDER, role: "member" as const, joinedAt: now - 96 * DAY },
    { id: "m-5", userId: "u-priya", householdId: BAKERY, role: "admin" as const, joinedAt: now - 120 * DAY },
    { id: "m-6", userId: ME, householdId: BAKERY, role: "member" as const, joinedAt: now - 60 * DAY },
    { id: "m-7", userId: "u-jonas", householdId: BAKERY, role: "member" as const, joinedAt: now - 110 * DAY },
    { id: "m-8", userId: "u-lena", householdId: FENWICK, role: "admin" as const, joinedAt: now - 640 * DAY },
    { id: "m-9", userId: ME, householdId: FENWICK, role: "member" as const, joinedAt: now - 640 * DAY, leftAt: now - 292 * DAY },
  ];

  // ---- responsibilities ----
  const rota = [ME, "u-tomas", "u-bea", "u-kofi"];
  const templates = [
    { title: "Kitchen reset", symbol: "fork.knife", points: 10, weekdays: [0, 1, 2, 3, 4, 5, 6] },
    { title: "Bins out", symbol: "trash", points: 15, weekdays: [4] },
    { title: "Bathroom clean", symbol: "drop", points: 25, weekdays: [6] },
    { title: "Hallway and stairs", symbol: "house", points: 20, weekdays: [0] },
    { title: "Recycling to the kerb", symbol: "arrow.triangle.2.circlepath", points: 10, weekdays: [1] },
    { title: "Water the plants", symbol: "leaf", points: 5, weekdays: [3, 0] },
    { title: "Shared shop", symbol: "cart", points: 20, weekdays: [6] },
  ];
  const tasks: Task[] = [];
  let n = 0;
  const push = (t: Omit<Task, "id">) => tasks.push({ ...t, id: `t-${n++}` });
  for (let offset = -21; offset <= 6; offset++) {
    if (offset === 0) continue;
    const day = shiftDay(today, offset);
    const weekday = keyToDate(day).getDay();
    templates.forEach((tpl, i) => {
      if (!tpl.weekdays.includes(weekday)) return;
      const turn = tpl.weekdays.length === 7 ? offset + 21 : Math.floor((offset + 21) / 7);
      const assigneeId = rota[(turn + i) % rota.length];
      const done = offset < 0 && !skip(offset + 21, i);
      push({ householdId: CALDER, title: tpl.title, symbol: tpl.symbol, points: tpl.points, assigneeId, day, doneAt: done ? at(offset, 19) : undefined });
    });
  }
  // Today, part-way through.
  const earlier = Math.min(at(0, 8), now - 20 * 60_000);
  push({ householdId: CALDER, title: "Water the plants", symbol: "leaf", points: 5, assigneeId: ME, day: today, doneAt: earlier });
  push({ householdId: CALDER, title: "Kitchen reset", symbol: "fork.knife", points: 10, assigneeId: ME, day: today });
  push({ householdId: CALDER, title: "Bins out", symbol: "trash", points: 15, assigneeId: ME, day: today });
  push({ householdId: CALDER, title: "Recycling to the kerb", symbol: "arrow.triangle.2.circlepath", points: 10, assigneeId: "u-tomas", day: today, doneAt: earlier });
  push({ householdId: CALDER, title: "Hallway and stairs", symbol: "house", points: 20, assigneeId: "u-bea", day: today });

  const bakeryRota = ["u-priya", ME, "u-jonas"];
  for (let offset = -10; offset <= 4; offset++) {
    const day = shiftDay(today, offset);
    push({
      householdId: BAKERY,
      title: offset % 3 === 0 ? "Sweep the yard" : "Kitchen reset",
      symbol: offset % 3 === 0 ? "leaf" : "fork.knife",
      points: 10,
      assigneeId: bakeryRota[(offset + 10) % 3],
      day,
      doneAt: offset < 0 && !skip(offset + 10, 2) ? at(offset, 20) : undefined,
    });
  }

  // ---- offers and rewards ----
  const offers: Offer[] = [
    { id: "o-1", householdId: CALDER, fromId: "u-kofi", title: "Cover my bathroom clean on Saturday", points: 30, createdAt: now - 5 * HOUR },
    { id: "o-2", householdId: CALDER, fromId: "u-bea", title: "Wait in for the boiler engineer, Tuesday 8 to 12", points: 40, createdAt: now - 26 * HOUR },
    { id: "o-3", householdId: CALDER, fromId: "u-tomas", title: "Swap bins week with me", points: 20, createdAt: now - 2 * DAY },
    { id: "o-4", householdId: CALDER, fromId: ME, title: "Take my recycling run on Monday", points: 15, createdAt: now - 3 * DAY, takenBy: "u-tomas" },
    { id: "o-5", householdId: CALDER, fromId: "u-tomas", title: "Do my kitchen reset after night shift", points: 15, createdAt: now - 9 * DAY, takenBy: ME, doneAt: now - 8 * DAY },
    { id: "o-6", householdId: CALDER, fromId: "u-kofi", title: "Collect my parcel from the depot", points: 25, createdAt: now - 14 * DAY, takenBy: ME, doneAt: now - 13 * DAY },
    { id: "o-7", householdId: CALDER, fromId: ME, title: "Hoover the stairs for me this Sunday", points: 20, createdAt: now - 17 * DAY, takenBy: "u-bea", doneAt: now - 16 * DAY },
    { id: "o-8", householdId: BAKERY, fromId: "u-jonas", title: "Help me carry the old fridge down", points: 20, createdAt: now - 20 * HOUR },
  ];
  const rewards = [
    { id: "r-1", householdId: CALDER, title: "Pick Friday's film", cost: 40, symbol: "tv" },
    { id: "r-2", householdId: CALDER, title: "Skip one kitchen reset", cost: 60, symbol: "fork.knife" },
    { id: "r-3", householdId: CALDER, title: "A week off bins", cost: 120, symbol: "trash" },
    { id: "r-4", householdId: CALDER, title: "The parking space for a week", cost: 150, symbol: "car" },
    { id: "r-5", householdId: CALDER, title: "House buys your takeaway", cost: 220, symbol: "takeoutbag.and.cup.and.straw" },
    { id: "r-6", householdId: BAKERY, title: "First pick of the studio hours", cost: 50, symbol: "clock" },
  ];
  const redemptions = [
    { id: "x-1", householdId: CALDER, rewardId: "r-1", userId: ME, at: now - 9 * DAY },
    { id: "x-2", householdId: CALDER, rewardId: "r-2", userId: "u-bea", at: now - 12 * DAY },
  ];

  // ---- commitments ----
  const commitments: Commitment[] = [
    { id: "c-1", householdId: CALDER, userId: ME, text: "Call the landlord about the damp patch", due: today, createdAt: now - 3 * DAY },
    { id: "c-2", householdId: CALDER, userId: ME, text: "Fix the wobbly shelf in the hallway", due: shiftDay(today, 2), createdAt: now - 2 * DAY },
    { id: "c-3", householdId: CALDER, userId: "u-tomas", text: "Replace the bulb on the landing", due: shiftDay(today, -1), createdAt: now - 6 * DAY },
    { id: "c-4", householdId: CALDER, userId: "u-bea", text: "Pay my share of the broadband", due: shiftDay(today, -3), createdAt: now - 8 * DAY, keptAt: now - 4 * DAY },
    { id: "c-5", householdId: CALDER, userId: "u-kofi", text: "Deep clean the oven", due: shiftDay(today, 4), createdAt: now - 1 * DAY },
    { id: "c-6", householdId: CALDER, userId: "u-kofi", text: "Bring the spare key back from work", due: shiftDay(today, -6), createdAt: now - 10 * DAY, keptAt: now - 7 * DAY },
    { id: "c-7", householdId: CALDER, userId: ME, text: "Book the chimney sweep", due: shiftDay(today, -9), createdAt: now - 15 * DAY, keptAt: now - 10 * DAY },
    { id: "c-8", householdId: CALDER, userId: ME, text: "Sort the meter reading", due: shiftDay(today, -14), createdAt: now - 20 * DAY, keptAt: now - 14 * DAY },
    { id: "c-9", householdId: CALDER, userId: "u-tomas", text: "Move my boxes out of the cupboard", due: shiftDay(today, -12), createdAt: now - 19 * DAY },
    { id: "c-10", householdId: CALDER, userId: "u-bea", text: "Order new bin bags and sponges", due: shiftDay(today, -16), createdAt: now - 21 * DAY, keptAt: now - 17 * DAY },
    { id: "c-11", householdId: BAKERY, userId: ME, text: "Label my shelf in the cold store", due: shiftDay(today, 1), createdAt: now - 2 * DAY },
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
    { id: "k-8", householdId: BAKERY, fromId: "u-priya", toId: ME, message: "Thanks for locking up on Friday.", at: now - 4 * DAY },
  ];

  // ---- agreements ----
  const agreements = [
    {
      householdId: CALDER,
      version: 3,
      updatedAt: now - 12 * DAY,
      clauses: [
        { id: "cl-1", title: "Shared spaces", body: "Kitchen, living room and hallway are left the way you'd want to find them. Washing-up is done the same day." },
        { id: "cl-2", title: "Quiet hours", body: "Eleven at night to seven in the morning, Sunday to Thursday. Tomás sleeps days after night shifts, so headphones before two." },
        { id: "cl-3", title: "Guests", body: "A heads-up in the house chat the day before. Up to three nights in a row; longer than that, ask everyone first." },
        { id: "cl-4", title: "Bills and money", body: "Rent and bills are split four ways and paid by the first of the month. Shared shop comes out of the house pot." },
        { id: "cl-5", title: "Cleaning and the rota", body: "The rota is in HOMEBASE. If you can't do your turn, put it up as an offer before the day, not after." },
        { id: "cl-6", title: "Food and shared things", body: "Top shelf of the fridge is shared. Anything with a name on it is not. Replace what you finish." },
        { id: "cl-7", title: "Sorting things out", body: "Raise it within two days, in person. House meeting on the first Sunday of the month, half an hour, no phones." },
      ],
      signatures: [
        { userId: ME, version: 3, at: now - 12 * DAY },
        { userId: "u-bea", version: 3, at: now - 11 * DAY },
        { userId: "u-tomas", version: 3, at: now - 10 * DAY },
        { userId: "u-kofi", version: 2, at: now - 90 * DAY },
      ],
    },
    {
      householdId: BAKERY,
      version: 1,
      updatedAt: now - 6 * DAY,
      clauses: [
        { id: "cl-b1", title: "The kitchen", body: "Shared with the studio downstairs. Surfaces wiped and nothing left in the sink overnight." },
        { id: "cl-b2", title: "The yard and the van", body: "Yard is swept in turn. The van is Jonas's; ask before borrowing it." },
        { id: "cl-b3", title: "Locking up", body: "Last one out checks the side door and sets the alarm." },
      ],
      signatures: [
        { userId: "u-priya", version: 1, at: now - 6 * DAY },
        { userId: "u-jonas", version: 1, at: now - 5 * DAY },
      ],
    },
    { householdId: FENWICK, version: 1, updatedAt: now - 600 * DAY, clauses: [], signatures: [] },
  ];

  return { v: 1, meId: ME, activeHouseholdId: CALDER, users, households, memberships, tasks, offers, rewards, redemptions, commitments, thanks, agreements };
}
