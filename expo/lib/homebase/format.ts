import { dayKey, keyToDate, shiftDay } from "./logic";
import type { Availability, Household, Repeat } from "./types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const weekdayLetter = (key: string) => WEEKDAYS[keyToDate(key).getDay()].slice(0, 1);
export const weekdayName = (key: string) => WEEKDAYS[keyToDate(key).getDay()];
export const dayNumber = (key: string) => String(keyToDate(key).getDate());

/** "Friday 25 December" */
export function longDate(key: string): string {
  const d = keyToDate(key);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Today", "Tomorrow", "Yesterday", or "Sat 27 Dec". */
export function nearDay(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === shiftDay(today, 1)) return "Tomorrow";
  if (key === shiftDay(today, -1)) return "Yesterday";
  const d = keyToDate(key);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "Sat 27 Dec": a day on its own, for records that must read the same whenever they are opened. */
export function shortDay(key: string): string {
  const d = keyToDate(key);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "Sat, 27 Dec": a day as a heading or a deadline. */
export function dayHeading(key: string): string {
  const d = keyToDate(key);
  return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "Good morning", "Good afternoon" or "Good evening", by the hour on the phone. */
export function greeting(now: number): string {
  const h = new Date(now).getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** "27 Dec, 14:05": the moment something was recorded. */
export function stamp(at: number): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function ago(at: number, now: number): string {
  const mins = Math.max(0, Math.round((now - at) / 60_000));
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const today = dayKey(now);
  const day = dayKey(at);
  if (day === today) return `${Math.round(mins / 60)} h ago`;
  if (day === shiftDay(today, -1)) return "Yesterday";
  const days = Math.round((keyToDate(today).getTime() - keyToDate(day).getTime()) / 86_400_000);
  if (days < 7) return `${days} days ago`;
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "23 Dec": a date where room is tight. */
export function shortDate(at: number): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

export function dayMonth(at: number): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function monthYear(at: number): string {
  const d = new Date(at);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "14 Calder Street", or just the name for a household known by its name alone. */
export const houseLabel = (h: Household) => (h.number ? `${h.number} ${h.name}` : h.name);
export const firstName = (name: string) => name.split(" ")[0];

const list = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** "Every day", "Every Thursday", "Every Tue and Fri", "Every 2 weeks". `startDay` gives a weekly rhythm its weekday. */
export function repeatLabel(r: Repeat, startDay: string): string {
  if (r.kind === "daily") return "Every day";
  if (r.kind === "weekly") return `Every ${weekdayName(startDay)}`;
  if (r.kind === "weekdays") {
    if (r.weekdays.length === 7) return "Every day";
    const days = [...r.weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return `Every ${list(days.map((d) => (days.length === 1 ? WEEKDAYS[d] : WEEKDAYS[d].slice(0, 3))))}`;
  }
  if (r.every === 1) return r.unit === "week" ? `Every ${weekdayName(startDay)}` : "Every day";
  return r.unit === "week" ? `Every ${r.every} weeks, ${weekdayName(startDay)}s` : `Every ${r.every} days`;
}

export const availabilityLabel: Record<Availability, string> = { limited: "Limited availability", usual: "Usual availability", more: "More availability" };
export const weekdayShort = (weekday: number) => WEEKDAYS[weekday].slice(0, 3);

/** For the middle of a sentence: "Today" becomes "today", "Every Friday" becomes "every Friday"; "Sat 27 Dec" stays. */
export function soft(text: string): string {
  return /^(Today|Tomorrow|Yesterday|Every|Just)\b/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}
