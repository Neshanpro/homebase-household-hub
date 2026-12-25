import { dayKey, keyToDate, shiftDay } from "./logic";
import type { Household } from "./types";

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

export function dayMonth(at: number): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function monthYear(at: number): string {
  const d = new Date(at);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export const houseLabel = (h: Household) => `${h.number} ${h.name}`;
export const firstName = (name: string) => name.split(" ")[0];
