import { describe, expect, test } from "bun:test";

import { seed } from "./fixture";
import { BACKUP_PREFIX, backupCurrent, createSaver, KEEP, KEY, type KeyValue, LEGACY_COPY, listCopies, loadSaved, OLDER, readCopy, type Saving, writeBackup } from "./persist";

const NOW = new Date(2026, 11, 25, 15, 0).getTime();

/** The phone's storage, in memory, with ways to make it fail or answer slowly. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const log: string[] = [];
  const kv = {
    failRead: false,
    failWrite: (_key: string) => false as boolean,
    /** Writes are kept but read back wrong, as a full or failing disk would. */
    corrupt: (_key: string) => false as boolean,
    delay: 0,
    writing: 0,
    most: 0,
    data,
    log,
    async getItem(key: string) {
      if (kv.failRead) throw new Error("storage did not answer");
      return data.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      kv.writing += 1;
      kv.most = Math.max(kv.most, kv.writing);
      try {
        if (kv.delay) await new Promise((r) => setTimeout(r, kv.delay));
        if (kv.failWrite(key)) throw new Error("write failed");
        data.set(key, kv.corrupt(key) ? value.slice(0, 10) : value);
        log.push(key);
      } finally {
        kv.writing -= 1;
      }
    },
    async removeItem(key: string) {
      data.delete(key);
      log.push(`-${key}`);
    },
    async getAllKeys() {
      return [...data.keys()];
    },
  };
  return kv satisfies KeyValue;
}

const current = () => JSON.stringify(seed(NOW));
/** What an earlier version saved: the same data without what version 7 added. */
const older = (v: number, name = "Calder Street") => {
  const { workspace: _w, ...rest } = JSON.parse(current());
  return JSON.stringify({ ...rest, v, households: rest.households.map((h: { name: string }, i: number) => (i === 0 ? { ...h, name, number: "14" } : h)) });
};
const backups = (kv: ReturnType<typeof memory>) => [...kv.data.keys()].filter((k) => k.startsWith(BACKUP_PREFIX));

describe("where data is saved", () => {
  test("the place carries the same number as the shape of the data in it", () => {
    expect(KEY).toBe(`homebase.state.v${seed(NOW).v}`);
    expect(OLDER).toEqual(["homebase.state.v6", "homebase.state.v5", "homebase.state.v4", "homebase.state.v3", "homebase.state.v2", "homebase.state.v1"]);
    expect(OLDER).not.toContain(KEY);
  });
});

describe("opening what is saved", () => {
  test("a first launch finds nothing, makes nothing and writes nothing", async () => {
    const kv = memory();
    expect(await loadSaved(kv, NOW)).toEqual({ kind: "empty" });
    expect(kv.data.size).toBe(0);
  });

  test("examples the last build saved under the v6 place and the person's own older data are both left exactly as they were", async () => {
    const examples = older(5);
    const own = older(4, "My Own Street");
    const kv = memory({ "homebase.state.v6": examples, "homebase.state.v4": own });
    const loaded = await loadSaved(kv, NOW);
    expect(loaded.kind).toBe("ready");
    if (loaded.kind !== "ready") return;
    expect(loaded).toMatchObject({ from: "homebase.state.v6", upgraded: true });
    expect(loaded.owed).toBeUndefined();
    expect(loaded.state.v).toBe(7);
    // Saving the upgraded data goes to the new place only.
    const saver = createSaver(kv, { read: () => JSON.stringify(loaded.state), onStatus: () => {} });
    expect(await saver.request()).toBe(true);
    expect(kv.data.get("homebase.state.v6")).toBe(examples);
    expect(kv.data.get("homebase.state.v4")).toBe(own);
    expect(JSON.parse(kv.data.get(KEY)!).v).toBe(7);
    expect(kv.log.filter((k) => OLDER.includes(k) || OLDER.includes(k.slice(1)))).toEqual([]);
    // The person's own older data is still reachable, by name.
    const copies = await listCopies(kv);
    expect(copies.find((c) => c.id === "homebase.state.v4")).toMatchObject({ kind: "older", readable: true });
    expect((await readCopy(kv, "homebase.state.v4"))!.households[0].name).toBe("14 My Own Street");
  });

  for (const v of [1, 2, 3, 4, 5]) {
    test(`data saved only under the v${v} place is opened, and that place is not touched`, async () => {
      // The fixture stands in for every version here: each version's own shape is covered in migrate.test.ts.
      const raw = older(v);
      const kv = memory({ [`homebase.state.v${v}`]: raw });
      const loaded = await loadSaved(kv, NOW);
      expect(loaded).toMatchObject({ kind: "ready", from: `homebase.state.v${v}`, upgraded: true });
      expect(kv.data.get(`homebase.state.v${v}`)).toBe(raw);
      expect(kv.data.has(KEY)).toBe(false);
    });
  }

  test("the newest place wins when several hold data", async () => {
    const kv = memory({ [KEY]: current(), "homebase.state.v6": older(5), "homebase.state.v2": older(2) });
    expect(await loadSaved(kv, NOW)).toMatchObject({ kind: "ready", from: KEY, upgraded: false });
    expect(backups(kv)).toEqual([]);
  });

  test("older-shaped data in the current place is copied, and the copy checked, before it may be replaced", async () => {
    const raw = JSON.stringify({ ...JSON.parse(current()), v: 6 });
    const kv = memory({ [KEY]: raw });
    const loaded = await loadSaved(kv, NOW);
    expect(loaded).toMatchObject({ kind: "ready", upgraded: true });
    expect(backups(kv).length).toBe(1);
    expect(JSON.parse(kv.data.get(backups(kv)[0])!).raw).toBe(raw);
    expect(kv.data.get(KEY)).toBe(raw);
  });

  test("when that copy cannot be made, it is owed and nothing is written until it exists", async () => {
    const raw = JSON.stringify({ ...JSON.parse(current()), v: 6 });
    const kv = memory({ [KEY]: raw });
    kv.failWrite = (key) => key.startsWith(BACKUP_PREFIX);
    const loaded = await loadSaved(kv, NOW);
    if (loaded.kind !== "ready") throw new Error("not ready");
    expect(loaded.owed).toEqual({ raw, from: KEY });
    const seen: Saving[] = [];
    const saver = createSaver(kv, { read: () => JSON.stringify(loaded.state), onStatus: (x) => seen.push(x), now: () => NOW });
    saver.owe(loaded.owed!.raw, loaded.owed!.from);
    expect(await saver.request()).toBe(false);
    expect(seen.at(-1)).toBe("error");
    expect(kv.data.get(KEY)).toBe(raw);
    // Storage recovers: the copy is made first, then the data is saved.
    kv.failWrite = () => false;
    expect(await saver.request()).toBe(true);
    expect(seen.at(-1)).toBe("saved");
    expect(JSON.parse(kv.data.get(backups(kv)[0])!).raw).toBe(raw);
    expect(JSON.parse(kv.data.get(KEY)!).v).toBe(7);
  });

  test("data that cannot be read is left where it is, with a copy reported only when it was written and read back", async () => {
    const kv = memory({ [KEY]: "{not json" });
    const loaded = await loadSaved(kv, NOW);
    expect(loaded.kind).toBe("unreadable");
    if (loaded.kind !== "unreadable") return;
    expect(loaded.copy).toBe(backups(kv)[0]);
    expect(JSON.parse(kv.data.get(loaded.copy!)!).raw).toBe("{not json");
    expect(kv.data.get(KEY)).toBe("{not json");
    expect((await listCopies(kv))[0]).toMatchObject({ kind: "backup", reason: "unreadable", readable: false });
  });

  test("no copy is claimed when the copy could not be written, or did not read back the same", async () => {
    const failing = memory({ [KEY]: "{not json" });
    failing.failWrite = () => true;
    expect(await loadSaved(failing, NOW)).toEqual({ kind: "unreadable", from: KEY, copy: null });
    const wrong = memory({ [KEY]: "{not json" });
    wrong.corrupt = (key) => key.startsWith(BACKUP_PREFIX);
    expect(await loadSaved(wrong, NOW)).toEqual({ kind: "unreadable", from: KEY, copy: null });
    expect(backups(wrong)).toEqual([]);
    expect(wrong.data.get(KEY)).toBe("{not json");
  });

  test("when the phone's storage does not answer, nothing is known and nothing is written", async () => {
    const kv = memory({ [KEY]: current() });
    kv.failRead = true;
    expect(await loadSaved(kv, NOW)).toEqual({ kind: "unavailable" });
    expect(kv.log).toEqual([]);
  });
});

describe("safety copies", () => {
  test("several are kept, the same data is not copied twice, and the oldest goes only after a newer one is checked", async () => {
    const kv = memory();
    const first = await writeBackup(kv, "data-0", "reset", KEY, NOW);
    expect(await writeBackup(kv, "data-0", "reset", KEY, NOW + 1)).toBe(first);
    for (let i = 1; i < KEEP; i++) expect(await writeBackup(kv, `data-${i}`, "reset", KEY, NOW + i * 10)).not.toBeNull();
    expect(backups(kv).length).toBe(KEEP);
    // One more: the oldest goes, the rest stay.
    await writeBackup(kv, "data-new", "switch", KEY, NOW + 1000);
    expect(backups(kv).length).toBe(KEEP);
    expect(kv.data.has(first!)).toBe(false);
    // A copy that fails takes nothing away.
    kv.failWrite = () => true;
    const before = backups(kv);
    expect(await writeBackup(kv, "data-lost", "reset", KEY, NOW + 2000)).toBeNull();
    expect(backups(kv)).toEqual(before);
  });

  test("replacing what is in use is refused unless it was copied first", async () => {
    const kv = memory({ [KEY]: current() });
    kv.failWrite = () => true;
    expect(await backupCurrent(kv, "reset", NOW)).toBe(false);
    kv.failWrite = () => false;
    expect(await backupCurrent(kv, "reset", NOW)).toBe(true);
    expect(JSON.parse(kv.data.get(backups(kv)[0])!)).toMatchObject({ reason: "reset", from: KEY, raw: current() });
    // Nothing saved yet: nothing to copy, so nothing stands in the way.
    expect(await backupCurrent(memory(), "reset", NOW)).toBe(true);
  });

  test("copies are listed newest first, then what earlier versions left, and only real copies can be opened", async () => {
    const kv = memory({ "homebase.state.v3": older(3), [LEGACY_COPY]: "{broken" });
    await writeBackup(kv, current(), "reset", KEY, NOW);
    await writeBackup(kv, older(5), "switch", KEY, NOW + 5);
    const copies = await listCopies(kv);
    expect(copies.map((c) => [c.kind, c.reason, c.readable])).toEqual([["backup", "switch", true], ["backup", "reset", true], ["older", undefined, true], ["legacy", undefined, false]]);
    expect(copies[0].households.length).toBeGreaterThan(0);
    expect(await readCopy(kv, copies[1].id)).toMatchObject({ v: 7 });
    expect(await readCopy(kv, LEGACY_COPY)).toBeNull();
    expect(await readCopy(kv, KEY)).toBeNull();
    expect(await readCopy(kv, "anything-else")).toBeNull();
  });
});

describe("saving", () => {
  test("writes go one at a time and the last change is what ends up saved", async () => {
    const kv = memory();
    kv.delay = 5;
    let value = "a";
    const seen: Saving[] = [];
    const saver = createSaver(kv, { read: () => value, onStatus: (x) => seen.push(x) });
    const one = saver.request();
    value = "b";
    const two = saver.request();
    value = "c";
    const three = saver.request();
    expect(await Promise.all([one, two, three])).toEqual([true, true, true]);
    expect(kv.most).toBe(1);
    expect(kv.data.get(KEY)).toBe("c");
    expect(seen[0]).toBe("saving");
    expect(seen.at(-1)).toBe("saved");
    expect(await saver.settled()).toBe(true);
  });

  test("a failed save is reported as failed, never as saved, and Try again saves it", async () => {
    const kv = memory();
    kv.failWrite = () => true;
    const seen: Saving[] = [];
    const saver = createSaver(kv, { read: () => "x", onStatus: (x) => seen.push(x) });
    expect(await saver.request()).toBe(false);
    expect(seen).toEqual(["saving", "error"]);
    expect(seen).not.toContain("saved");
    expect(await saver.settled()).toBe(false);
    expect(kv.data.has(KEY)).toBe(false);
    kv.failWrite = () => false;
    expect(await saver.request()).toBe(true);
    expect(seen.at(-1)).toBe("saved");
    expect(kv.data.get(KEY)).toBe("x");
  });
});
