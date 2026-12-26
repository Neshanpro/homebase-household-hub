import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import * as logic from "./logic";
import { seed } from "./seed";
import type { State } from "./types";

// Example data kept on this phone only. A backend replaces this file: screens read through the hooks
// below and change things through `act`, so nothing else knows where the data lives.
const KEY = "homebase.state.v4";

let state: State = seed();
const listeners = new Set<() => void>();

function set(next: State) {
  if (next === state) return;
  state = next;
  for (const notify of listeners) notify();
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw) return;
    const saved = JSON.parse(raw) as State;
    if (saved?.v === 2 && Array.isArray(saved.tasks) && Array.isArray(saved.templates)) {
      state = saved;
      for (const notify of listeners) notify();
      syncDay(logic.dayKey(Date.now()));
    }
  })
  .catch(() => {});

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
const read = () => state;

export function useHomebase(): State {
  return useSyncExternalStore(subscribe, read, read);
}

export function getState(): State {
  return state;
}

/**
 * Applies a rule from `logic`. Returns whether it changed anything, and a function that puts things back
 * as they were (for an Undo).
 */
export function act(change: (s: State) => State): { changed: boolean; undo: () => void } {
  const before = state;
  const next = change(state);
  set(next);
  return { changed: next !== before, undo: () => set(before) };
}

/**
 * Makes the dated tasks that repeating responsibilities are due. Called when saved data loads and when the day
 * changes; it adds only what is new, so it is safe to call again.
 */
export function syncDay(today: string) {
  set(logic.materialise(state, today));
}

export function restoreExamples() {
  set(seed());
}

export { logic };
