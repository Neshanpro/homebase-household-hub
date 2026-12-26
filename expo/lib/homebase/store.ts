import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { emptyState } from "./blank";
import * as logic from "./logic";
import { backupCurrent, type Copy, createSaver, type KeyValue, listCopies, loadSaved, readCopy, type Saving, SESSION } from "./persist";
import { seed } from "./seed";
import { applyWithUndo } from "./undo";
import type { State } from "./types";

// The data the screens show, kept on this phone only. A backend replaces this file and `persist.ts`: screens
// read through the hooks below and change things through `act`, so nothing else knows where the data lives.
// What may be written over what is decided in `persist.ts`; this file holds the state and tells the screens
// whether it is loading, saving, saved or failed.

const kv: KeyValue = AsyncStorage;

/**
 * `loading` until saved data has been read. `unreadable`: data was found and cannot be used. `unavailable`: the
 * phone's storage did not answer, so nothing is known about what is saved.
 */
export type Storage = "loading" | "ready" | "unreadable" | "unavailable";
/** Inside the demo, or not. There is no other way in until accounts exist. */
export type Mode = "demo" | "out";

export interface Status {
  storage: Storage;
  mode: Mode;
  saving: Saving;
  /** Whether a demo is saved on this phone to go back into. */
  hasDemo: boolean;
  /** For `unreadable`: where the data is, and the safety copy that was written and read back, if one was. */
  problem: { from: string; copy: string | null } | null;
}

let state: State = emptyState();
let status: Status = { storage: "loading", mode: "out", saving: "idle", hasDemo: false, problem: null };
const listeners = new Set<() => void>();
const emit = () => {
  for (const notify of listeners) notify();
};
const put = (next: Partial<Status>) => {
  status = { ...status, ...next };
  emit();
};

const saver = createSaver(kv, { read: () => JSON.stringify(state), onStatus: (saving) => put({ saving }) });
/** Data may be changed only once what is saved has been read, and only inside the demo. */
const editable = () => status.storage === "ready" && status.mode === "demo";

function set(next: State) {
  if (next === state || !editable()) return;
  state = next;
  emit();
  void saver.request();
}

async function load() {
  let flag: string | null = null;
  try {
    flag = await kv.getItem(SESSION);
  } catch {
    put({ storage: "unavailable", problem: null });
    return;
  }
  const loaded = await loadSaved(kv, Date.now());
  if (loaded.kind === "unavailable") return put({ storage: "unavailable", problem: null });
  if (loaded.kind === "unreadable") return put({ storage: "unreadable", problem: { from: loaded.from, copy: loaded.copy } });
  if (loaded.kind === "empty") {
    // A first launch. No examples are made here: the person chooses Explore demo, or nothing.
    state = emptyState();
    return put({ storage: "ready", mode: "out", hasDemo: false, problem: null });
  }
  state = loaded.state;
  // Data saved before the welcome screen existed was already in use: the person carries straight on.
  put({ storage: "ready", mode: flag === "out" ? "out" : "demo", hasDemo: true, problem: null });
  if (loaded.owed) saver.owe(loaded.owed.raw, loaded.owed.from);
  if (loaded.upgraded) void saver.request();
  syncDay(logic.dayKey(Date.now()));
}

const start = () => load().catch(() => put({ storage: "unavailable", problem: null }));
void start();

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
const read = () => state;
const readStatus = () => status;

export function useHomebase(): State {
  return useSyncExternalStore(subscribe, read, read);
}

export function useStatus(): Status {
  return useSyncExternalStore(subscribe, readStatus, readStatus);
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
 * only while nothing else has changed since, and otherwise leaves everything as it is. Nothing can be changed
 * before saved data has been read, or outside the demo.
 */
export function act(change: (s: State) => State): { changed: boolean; undo: () => void } {
  if (!editable()) return { changed: false, undo: () => {} };
  const { changed, undo } = applyWithUndo(read, set, change);
  return {
    changed,
    undo: () => {
      if (!undo()) staleUndo();
    },
  };
}

/** Resolves once nothing is being written: true when the last change is saved on the phone, false when it is not. */
export function whenSaved(): Promise<boolean> {
  return saver.settled();
}

/** Tries the write that failed again. */
export function retrySave(): Promise<boolean> {
  return saver.request();
}

/**
 * Makes the dated tasks that repeating responsibilities are due. Called when saved data loads and when the day
 * changes; it adds only what is new, so it is safe to call again.
 */
export function syncDay(today: string) {
  if (!editable()) return;
  set(logic.materialise(state, today));
}

/** The same, up to a later day, for when someone looks at a week further ahead than is usually kept made. */
export function syncThrough(today: string, day: string) {
  if (!editable()) return;
  set(logic.materialise(state, today, day));
}

/** Tries reading the saved data again, for when the phone's storage was only briefly unavailable. */
export function retryLoad() {
  put({ storage: "loading", problem: null });
  void start();
}

const remember = (mode: Mode) => kv.setItem(SESSION, mode).catch(() => {});

/**
 * Explore demo. Goes back into the demo saved on this phone when there is one; otherwise makes the example
 * household, the only place examples are ever made. Resolves false when the examples could not be saved.
 */
export async function enterDemo(): Promise<boolean> {
  if (status.storage !== "ready") return false;
  if (status.hasDemo) {
    put({ mode: "demo" });
    void remember("demo");
    syncDay(logic.dayKey(Date.now()));
    return true;
  }
  state = logic.materialise(seed(), logic.dayKey(Date.now()));
  put({ mode: "demo", hasDemo: true });
  void remember("demo");
  return saver.request();
}

/** Leaves the demo for the welcome screen. The demo stays saved on this phone, exactly as it is. */
export async function leaveDemo(): Promise<void> {
  await saver.settled();
  put({ mode: "out" });
  await remember("out");
}

export type Replaced = "done" | "noCopy" | "notSaved" | "unreadable";

/**
 * Starts the demo again from the examples. Whatever is saved now is first written to a safety copy and read back;
 * when that cannot be done, nothing is replaced ("noCopy"). Only the demo is ever replaced.
 */
export async function resetDemo(): Promise<Replaced> {
  await saver.settled();
  if (!(await backupCurrent(kv, "reset", Date.now()))) return "noCopy";
  state = logic.materialise(seed(), logic.dayKey(Date.now()));
  put({ storage: "ready", mode: "demo", hasDemo: true, problem: null });
  void remember("demo");
  return (await saver.request()) ? "done" : "notSaved";
}

/** The other copies of saved data on this phone: safety copies, and what earlier versions of the app left. */
export function savedCopies(): Promise<Copy[]> {
  return listCopies(kv).catch(() => []);
}

/**
 * Opens one of those copies in place of what is in use now, which is first written to a safety copy and read
 * back. The copy itself is left where it is.
 */
export async function openCopy(id: string): Promise<Replaced> {
  await saver.settled();
  let next: State | null = null;
  try {
    next = await readCopy(kv, id);
  } catch {
    next = null;
  }
  if (!next) return "unreadable";
  if (!(await backupCurrent(kv, "switch", Date.now()))) return "noCopy";
  state = logic.materialise(next, logic.dayKey(Date.now()));
  put({ storage: "ready", mode: "demo", hasDemo: true, problem: null });
  void remember("demo");
  return (await saver.request()) ? "done" : "notSaved";
}

export { logic };
