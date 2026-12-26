import { CURRENT, migrate } from "./migrate";
import type { State } from "./types";

// Where HOMEBASE data is kept on the phone, and the only code that decides what may be written over what.
// It knows nothing about React Native: the phone's storage is handed in as a `KeyValue`, so every rule here is
// tested with a plain in-memory one (persist.test.ts). The rules:
//  - the place data is saved carries the same number as the shape of the data in it;
//  - places used by earlier versions are read and never written or removed;
//  - nothing is replaced before a safety copy of it has been written and read back;
//  - a copy is only ever reported when it exists.

/** The part of the phone's storage this needs. AsyncStorage fits it as it is. */
export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
}

/** Where the current version saves. The number is the data's version, so the two cannot drift apart. */
export const KEY = `homebase.state.v${CURRENT}`;
/** Every place an earlier version saved to, newest first. Read, never written, never removed. */
export const OLDER = ["homebase.state.v6", "homebase.state.v5", "homebase.state.v4", "homebase.state.v3", "homebase.state.v2", "homebase.state.v1"].filter((k) => k !== KEY);
/** The single slot earlier versions copied unreadable data into. Left as it is, and listed among the copies. */
export const LEGACY_COPY = "homebase.unreadable";
export const BACKUP_PREFIX = "homebase.backup.";
/** Whether the person is inside the demo ("demo") or has left it ("out"). */
export const SESSION = "homebase.session";
/** How many safety copies are kept. The oldest goes only after a newer one has been written and read back. */
export const KEEP = 8;

export type BackupReason = "upgrade" | "unreadable" | "reset" | "switch";

export interface Copy {
  /** The storage key the copy is in. */
  id: string;
  kind: "backup" | "older" | "legacy";
  /** When a safety copy was made; unknown for a place an earlier version saved to. */
  at?: number;
  reason?: BackupReason;
  /** Whether the app can open it. An unreadable copy is still kept. */
  readable: boolean;
  /** The households in it, by name, so the person can tell copies apart. */
  households: string[];
}

interface Envelope {
  at: number;
  reason: BackupReason;
  from: string;
  raw: string;
}

const parse = (raw: string): State | null => {
  try {
    return migrate(JSON.parse(raw));
  } catch {
    return null;
  }
};

const envelope = (value: string | null): Envelope | null => {
  if (!value) return null;
  try {
    const e = JSON.parse(value) as Partial<Envelope>;
    return typeof e.raw === "string" && typeof e.at === "number" ? { at: e.at, reason: e.reason ?? "upgrade", from: String(e.from ?? ""), raw: e.raw } : null;
  } catch {
    return null;
  }
};

async function backupKeys(kv: KeyValue): Promise<string[]> {
  return (await kv.getAllKeys()).filter((k) => k.startsWith(BACKUP_PREFIX));
}

let serial = 0;

/**
 * Writes a safety copy of saved data exactly as it was found, then reads it back. Returns the copy's id only
 * when what was read back is what was written; otherwise null, and nothing may be replaced on the strength of it.
 * Data already copied word for word is not copied twice.
 */
export async function writeBackup(kv: KeyValue, raw: string, reason: BackupReason, from: string, now: number): Promise<string | null> {
  try {
    const existing = await backupKeys(kv);
    const held: { key: string; e: Envelope }[] = [];
    for (const key of existing) {
      const e = envelope(await kv.getItem(key));
      if (!e) continue;
      if (e.raw === raw) return key;
      held.push({ key, e });
    }
    serial += 1;
    const key = `${BACKUP_PREFIX}${now.toString(36)}-${serial.toString(36)}`;
    const value = JSON.stringify({ at: now, reason, from, raw } satisfies Envelope);
    await kv.setItem(key, value);
    if ((await kv.getItem(key)) !== value) {
      await kv.removeItem(key).catch(() => {});
      return null;
    }
    // Only now that the new copy is known to exist may the oldest ones beyond the limit go.
    const old = held.sort((a, b) => b.e.at - a.e.at).slice(KEEP - 1);
    for (const { key: k } of old) await kv.removeItem(k).catch(() => {});
    return key;
  } catch {
    return null;
  }
}

/** Every copy of saved data on the phone other than the one in use: safety copies, and what earlier versions left. */
export async function listCopies(kv: KeyValue): Promise<Copy[]> {
  const out: Copy[] = [];
  const names = (s: State | null) => (s ? s.households.map((h) => h.name) : []);
  for (const key of await backupKeys(kv)) {
    const e = envelope(await kv.getItem(key));
    if (!e) continue;
    const s = parse(e.raw);
    out.push({ id: key, kind: "backup", at: e.at, reason: e.reason, readable: Boolean(s), households: names(s) });
  }
  out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  for (const key of [...OLDER, LEGACY_COPY]) {
    const raw = await kv.getItem(key);
    if (!raw) continue;
    const s = parse(raw);
    out.push({ id: key, kind: key === LEGACY_COPY ? "legacy" : "older", readable: Boolean(s), households: names(s) });
  }
  return out;
}

/** The data in one copy, brought to the current shape; null when there is no such copy or it cannot be read. */
export async function readCopy(kv: KeyValue, id: string): Promise<State | null> {
  if (!id.startsWith(BACKUP_PREFIX) && !OLDER.includes(id) && id !== LEGACY_COPY) return null;
  const value = await kv.getItem(id);
  if (!value) return null;
  return parse(id.startsWith(BACKUP_PREFIX) ? (envelope(value)?.raw ?? "") : value);
}

export type Loaded =
  /** Nothing has ever been saved on this phone. Nothing is created here: that is the person's choice to make. */
  | { kind: "empty" }
  /**
   * Saved data, in the current shape. `owed` is set when the place it came from is the one about to be saved over
   * and no safety copy of it could be made yet: it must be copied before the first write.
   */
  | { kind: "ready"; state: State; from: string; upgraded: boolean; owed?: { raw: string; from: string } }
  /** Saved data was found and cannot be read. `copy` is the safety copy's id, or null when none could be made. */
  | { kind: "unreadable"; from: string; copy: string | null }
  /** The phone's storage did not answer. Nothing is known, and nothing is written. */
  | { kind: "unavailable" };

/**
 * Reads what is saved, newest place first, and brings it to the current shape. It writes nothing except a safety
 * copy: of unreadable data, and of data in the current place that an update is about to bring to a newer shape.
 */
export async function loadSaved(kv: KeyValue, now: number): Promise<Loaded> {
  let found: { key: string; raw: string } | null = null;
  try {
    for (const key of [KEY, ...OLDER]) {
      const raw = await kv.getItem(key);
      if (raw) {
        found = { key, raw };
        break;
      }
    }
  } catch {
    return { kind: "unavailable" };
  }
  if (!found) return { kind: "empty" };
  const { key, raw } = found;
  const state = parse(raw);
  if (!state) return { kind: "unreadable", from: key, copy: await writeBackup(kv, raw, "unreadable", key, now) };
  let version: unknown;
  try {
    version = (JSON.parse(raw) as { v?: unknown }).v;
  } catch {
    version = undefined;
  }
  const upgraded = key !== KEY || version !== CURRENT;
  if (key !== KEY || !upgraded) return { kind: "ready", state, from: key, upgraded };
  // The current place holds an older shape: it is about to be replaced, so it is copied first.
  const copy = await writeBackup(kv, raw, "upgrade", key, now);
  return { kind: "ready", state, from: key, upgraded, owed: copy ? undefined : { raw, from: key } };
}

/**
 * Makes sure whatever is in the current place has a safety copy. True when there is nothing there or the copy
 * was written and read back; false when it could not be, in which case the caller must not replace it.
 */
export async function backupCurrent(kv: KeyValue, reason: BackupReason, now: number): Promise<boolean> {
  try {
    const raw = await kv.getItem(KEY);
    if (!raw) return true;
    return Boolean(await writeBackup(kv, raw, reason, KEY, now));
  } catch {
    return false;
  }
}

export type Saving = "idle" | "saving" | "saved" | "error";

/**
 * Saves one write at a time, in order. A change made while a write is under way is written next, so the last
 * state always ends up saved and two writes never cross. A failed write is reported as an error, never as saved,
 * and stays owed: `request` again (Try again, or the next change) retries it. A safety copy that is still owed is
 * made before the first write, and while it cannot be made nothing is written.
 */
export function createSaver(kv: KeyValue, options: { read: () => string; onStatus: (status: Saving) => void; now?: () => number }) {
  let dirty = false;
  let running: Promise<boolean> | null = null;
  let owed: { raw: string; from: string } | null = null;

  async function drain(): Promise<boolean> {
    let ok = true;
    while (dirty && ok) {
      dirty = false;
      options.onStatus("saving");
      try {
        if (owed) {
          const copy = await writeBackup(kv, owed.raw, "upgrade", owed.from, (options.now ?? Date.now)());
          if (!copy) throw new Error("no safety copy");
          owed = null;
        }
        await kv.setItem(KEY, options.read());
      } catch {
        ok = false;
        // Still owed: the next request tries again.
        dirty = true;
      }
    }
    running = null;
    options.onStatus(ok ? "saved" : "error");
    return ok;
  }

  return {
    /** A safety copy to make before anything is written. */
    owe(raw: string, from: string) {
      owed = { raw, from };
    },
    /** Asks for the current state to be saved. Resolves true once it is, false when the write failed. */
    request(): Promise<boolean> {
      dirty = true;
      running ??= drain();
      return running;
    },
    /** Resolves when nothing is being written: true when everything asked for is saved. */
    settled(): Promise<boolean> {
      return running ?? Promise.resolve(!dirty);
    },
  };
}
