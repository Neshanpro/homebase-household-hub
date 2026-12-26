import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import * as logic from "./logic";
import { migrate } from "./migrate";
import { seed } from "./seed";
import { applyWithUndo } from "./undo";
import type { State } from "./types";

// Example data kept on this phone only. A backend replaces this file: screens read through the hooks
// below and change things through `act`, so nothing else knows where the data lives.
// A new place from this version on: the app starts from the current examples, and whatever earlier versions saved
// (homebase.state.v5, v4, v3) is left on the phone exactly as it was, neither read nor written.
const KEY = "homebase.state.v6";
/** Places a later version may read older data from, newest first. They are read, never written or removed. */
const OLDER: string[] = [];
/** Saved data that could not be read is copied here, untouched, before anything else is saved. */
const UNREADABLE = "homebase.unreadable";

/** `loading` until saved data has been read; `unreadable` when it was found and could not be used. */
export type Storage = "loading" | "ready" | "unreadable";

let state: State = seed();
let storage: Storage = "loading";
const listeners = new Set<() => void>();
const emit = () => {
  for (const notify of listeners) notify();
};

function set(next: State) {
  if (next === state) return;
  state = next;
  emit();
  // Nothing is saved until what was already on the phone has been read, and never over data that could not be read.
  if (storage === "ready") AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

async function load() {
  for (const key of [KEY, ...OLDER]) {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) continue;
    let saved: State | null = null;
    try {
      saved = migrate(JSON.parse(raw));
    } catch {
      saved = null;
    }
    if (!saved) {
      // Kept exactly as found, so it can still be recovered; the app waits for the person to decide.
      await AsyncStorage.setItem(UNREADABLE, raw).catch(() => {});
      storage = "unreadable";
      emit();
      return;
    }
    state = saved;
    storage = "ready";
    emit();
    if (key !== KEY) await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    syncDay(logic.dayKey(Date.now()));
    return;
  }
  // A first launch: the examples become this phone's data.
  storage = "ready";
  emit();
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  syncDay(logic.dayKey(Date.now()));
}

load().catch(() => {
  // The phone's storage itself could not be read. Nothing is written over it.
  storage = "unreadable";
  emit();
});

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
const read = () => state;
const readStorage = () => storage;

export function useHomebase(): State {
  return useSyncExternalStore(subscribe, read, read);
}

export function useStorage(): Storage {
  return useSyncExternalStore(subscribe, readStorage, readStorage);
}

export function getState(): State {
  return state;
}

let staleUndo: () => void = () => {};
/** What to do when an Undo is pressed after something else has changed (the app shows a short message). */
export function onStaleUndo(notify: () => void) {
  staleUndo = notify;
}

/**
 * Applies a rule from `logic`. Returns whether it changed anything, and an Undo for that change alone: it works
 * only while nothing else has changed since, and otherwise leaves everything as it is.
 */
export function act(change: (s: State) => State): { changed: boolean; undo: () => void } {
  const { changed, undo } = applyWithUndo(read, set, change);
  return {
    changed,
    undo: () => {
      if (!undo()) staleUndo();
    },
  };
}

/**
 * Makes the dated tasks that repeating responsibilities are due. Called when saved data loads and when the day
 * changes; it adds only what is new, so it is safe to call again.
 */
export function syncDay(today: string) {
  if (storage !== "ready") return;
  set(logic.materialise(state, today));
}

/** The same, up to a later day, for when someone looks at a week further ahead than is usually kept made. */
export function syncThrough(today: string, day: string) {
  if (storage !== "ready") return;
  set(logic.materialise(state, today, day));
}

/** Tries reading the saved data again, for when the phone's storage was only briefly unavailable. */
export function retryLoad() {
  storage = "loading";
  emit();
  load().catch(() => {
    storage = "unreadable";
    emit();
  });
}

/**
 * Starts again from the examples. The person's own choice, on this phone only. Data that could not be read
 * stays in its safe copy and in the place it was found.
 */
export function restoreExamples() {
  const fresh = seed();
  storage = "ready";
  state = logic.materialise(fresh, logic.dayKey(Date.now()));
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export { logic };
