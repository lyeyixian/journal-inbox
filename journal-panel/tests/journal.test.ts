import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { journalIn } from "../journal.ts";

const folder = () => join(mkdtempSync(join(tmpdir(), "journal-")), "journal");
const clock = (iso: string) => () => Date.parse(iso);
const words = (id: string, text: string) => ({ id, text, zone: "Asia/Kuala_Lumpur" });
const texts = async (journal: ReturnType<typeof journalIn>, day?: string) => (await journal.day(day ? { day } : null)).entries.map((entry) => entry.words);

// Check 1
test("a save sent twice is one entry", async () => {
  const journal = journalIn(folder(), clock("2026-12-27T05:00:00Z"));
  await journal.save(words("a", "The demo went fine."));
  await journal.save(words("a", "The demo went fine.\n"));
  assert.deepEqual(await texts(journal), ["The demo went fine."]);
});

// Check 2
test("different words from a second device are a second entry", async () => {
  const journal = journalIn(folder(), clock("2026-12-27T05:00:00Z"));
  await journal.save(words("a", "Left on the Mac."));
  await journal.save(words("a", "Left on the Mac, then more on the phone."));
  await journal.save(words("a", "Left on the Mac, then more on the phone."));
  assert.deepEqual(await texts(journal), ["Left on the Mac.", "Left on the Mac, then more on the phone."]);
});

test("empty words are not an entry", async () => {
  const journal = journalIn(folder());
  await assert.rejects(journal.save(words("a", "  \n ")), /Nothing to save/);
});

// Check 3
test("unfinished words come back after a restart, and go away after Save", async () => {
  const place = folder();
  await journalIn(place).keep(words("a", "Half a thought"));
  assert.deepEqual((await journalIn(place).start()).kept, { id: "a", text: "Half a thought" });
  const journal = journalIn(place, clock("2026-12-27T05:00:00Z"));
  await journal.save(words("a", "Half a thought, finished."));
  assert.deepEqual(await journalIn(place).start(), { kept: null, last: { day: "2026-12-27", time: "13:00" } });
});

test("a keep that arrives late does not bring saved words back", async () => {
  const journal = journalIn(folder());
  await journal.save(words("a", "Done for today."));
  await journal.keep(words("a", "Done for"));
  assert.equal((await journal.start()).kept, null);
});

test("an emptied box keeps nothing", async () => {
  const journal = journalIn(folder());
  await journal.keep(words("a", "Never mind"));
  await journal.keep(words("a", ""));
  assert.equal((await journal.start()).kept, null);
});

// Check 4
test("23:59 and 00:01 in Malaysia land on two different days", async () => {
  const place = folder();
  assert.deepEqual(await journalIn(place, clock("2026-12-27T15:59:00Z")).save(words("a", "Before.")), { day: "2026-12-27", time: "23:59" });
  assert.deepEqual(await journalIn(place, clock("2026-12-27T16:01:00Z")).save(words("b", "After.")), { day: "2026-12-28", time: "00:01" });
});

test("an entry keeps the exact moment and the device's time zone", async () => {
  const place = folder();
  await journalIn(place, clock("2026-12-27T16:01:02Z")).save({ id: "a", text: "Away.", zone: "Europe/Paris" });
  const file = new DatabaseSync(join(place, "journal.db"), { readOnly: true });
  assert.deepEqual({ ...file.prepare("select saved_at, zone from entries").get() }, { saved_at: Date.parse("2026-12-27T16:01:02Z"), zone: "Europe/Paris" });
});

// Check 5
test("Earlier and Later skip empty days, and a day reads first entry first", async () => {
  const place = folder();
  const on = (iso: string, id: string, text: string) => journalIn(place, clock(iso)).save(words(id, text));
  await on("2026-12-20T01:00:00Z", "a", "Twentieth.");
  await on("2026-12-24T01:00:00Z", "b", "First.");
  await on("2026-12-24T02:00:00Z", "c", "Second.");
  await on("2026-12-27T01:00:00Z", "d", "Twenty-seventh.");
  const journal = journalIn(place, clock("2026-12-28T01:00:00Z"));
  const today = await journal.day(null);
  assert.deepEqual([today.day, today.entries.length, today.before, today.after], ["2026-12-28", 0, "2026-12-27", null]);
  const middle = await journal.day({ day: "2026-12-24" });
  assert.deepEqual([middle.before, middle.after], ["2026-12-20", "2026-12-27"]);
  assert.deepEqual(await texts(journal, "2026-12-24"), ["First.", "Second."]);
  // From the last day with entries, Later leads nowhere rather than to an empty today.
  assert.equal((await journal.day({ day: "2026-12-27" })).after, null);
});

// Check 6: asked of a plain connection, as any other program would open the file.
for (const [what, sql] of [
  ["a change", "update entries set words = 'x'"],
  ["a delete", "delete from entries"],
  ["a replace", "insert or replace into entries values ('a', '2026-12-27', '13:00', 'x', 0, '')"],
  ["a replace by row number", "insert or replace into entries (rowid, id, day, time, words, saved_at, zone) values (1, 'z', '2026-12-27', '13:00', 'x', 0, '')"],
]) {
  test(`the file refuses ${what}`, async () => {
    const place = folder();
    const journal = journalIn(place, clock("2026-12-27T05:00:00Z"));
    await journal.save(words("a", "Slept well."));
    assert.throws(() => new DatabaseSync(join(place, "journal.db")).exec(sql), /A saved entry is never/);
    await journal.save(words("b", "Rain again."));
    assert.deepEqual(await texts(journal), ["Slept well.", "Rain again."]);
  });
}

// Check 7
test("only the owner can open the folder and the file", async () => {
  const place = folder();
  mkdirSync(place, { mode: 0o755 });
  await journalIn(place).start();
  assert.equal(statSync(place).mode & 0o777, 0o700);
  assert.equal(statSync(join(place, "journal.db")).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(place), ["journal.db"]);
});

// Check 12: the time of the last save, in a folder of its own, for the evening reminder to read.
test("each save writes its time, and nothing else, to the last-save folder", async () => {
  const lastSave = join(mkdtempSync(join(tmpdir(), "last-save-")), "made-on-first-save");
  const place = folder();
  const on = (iso: string) => journalIn(place, clock(iso), lastSave);
  const written = () => readFileSync(join(lastSave, "last-save.json"), "utf8");
  await on("2026-12-30T13:14:05Z").save(words("a", "Made-up words."));
  assert.equal(written(), '{"savedAt":"2026-12-30T21:14:05+08:00"}');
  await on("2026-12-30T16:00:09Z").save(words("b", "More made-up words."));
  assert.equal(written(), '{"savedAt":"2026-12-31T00:00:09+08:00"}');
  assert.deepEqual(readdirSync(lastSave), ["last-save.json"]);
});

test("words that are kept but not saved write no time", async () => {
  const lastSave = mkdtempSync(join(tmpdir(), "last-save-"));
  const journal = journalIn(folder(), Date.now, lastSave);
  await journal.keep(words("a", "Half a made-up thought"));
  await assert.rejects(journal.save(words("a", "  ")), /Nothing to save/);
  assert.deepEqual(readdirSync(lastSave), []);
});

test("a time that cannot be written leaves the entry saved, and only the log says so", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  // A file where the folder should be, so the write fails.
  const lastSave = join(mkdtempSync(join(tmpdir(), "last-save-")), "blocked");
  writeFileSync(lastSave, "");
  const journal = journalIn(folder(), clock("2026-12-30T13:14:05Z"), lastSave);
  assert.deepEqual(await journal.save(words("a", "Made-up words.")), { day: "2026-12-30", time: "21:14" });
  assert.deepEqual(await texts(journal), ["Made-up words."]);
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(log.mock.calls[0].arguments.join(" "), /Made-up words/);
});
