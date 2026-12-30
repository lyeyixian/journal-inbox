import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { moment, stamp } from "./entry.ts";

export type Words = { id: string; text: string; zone?: string };
export type When = { day: string; time: string };
export type Day = { day: string; today: string; entries: { time: string; words: string }[]; before: string | null; after: string | null };

function open(folder: string): DatabaseSync {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  const db = new DatabaseSync(`${folder}/journal.db`, { timeout: 5000 });
  db.exec(`
    create table if not exists entries (id text primary key, day text not null, time text not null, words text not null, saved_at integer not null, zone text not null) strict;
    create index if not exists entries_by_day on entries (day);
    create table if not exists unfinished (only integer primary key check (only = 1), id text not null, words text not null) strict;
  `);
  // Entries are only added: the file itself refuses to change or delete one, whoever asks. An "insert or replace"
  // deletes without firing the delete trigger on a connection that leaves recursive_triggers off, so it has its own.
  db.exec(`
    pragma recursive_triggers = on;
    create trigger if not exists entries_no_change before update on entries begin select raise(abort, 'A saved entry is never changed'); end;
    create trigger if not exists entries_no_delete before delete on entries begin select raise(abort, 'A saved entry is never deleted'); end;
    create trigger if not exists entries_no_replace before insert on entries when exists (select 1 from entries where id = new.id or rowid = new.rowid)
      begin select raise(abort, 'A saved entry is never replaced'); end;
  `);
  chmodSync(`${folder}/journal.db`, 0o600);
  return db;
}

const saved = (db: DatabaseSync, id: string) => db.prepare("select day, time, words from entries where id = ?").get(id) as (When & { words: string }) | undefined;

/** Runs `work` holding the write lock, so nothing is read and then changed underneath it. */
function inOneWrite<T>(db: DatabaseSync, work: () => T): T {
  db.exec("begin immediate");
  try {
    const result = work();
    db.exec("commit");
    return result;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

/**
 * Writes the time of a save, and nothing else, for a reader that must never see an entry.
 * The file is replaced whole by a rename, so a reader never finds half of it.
 * A failure only goes to the log: the entry is already saved.
 */
function noteSave(folder: string, at: number) {
  try {
    mkdirSync(folder, { recursive: true });
    const file = `${folder}/last-save.json`;
    writeFileSync(`${file}.tmp`, JSON.stringify({ savedAt: moment(at) }));
    renameSync(`${file}.tmp`, file);
  } catch (error) {
    console.error("The entry is saved, but the time of the save was not written.", error);
  }
}

/**
 * The journal kept in one folder. The clock is handed in, so a test can write at any time.
 * With a last-save folder, each save also notes its time there.
 */
export function journalIn(folder: string, now: () => number = Date.now, lastSaveFolder?: string) {
  let db: DatabaseSync | undefined;
  const journal = () => (db ??= open(folder));
  return {
    /** What the box starts with: the unfinished words, and when the last entry was saved. */
    start: async (): Promise<{ kept: { id: string; text: string } | null; last: When | null }> => {
      const kept = journal().prepare("select id, words as text from unfinished").get() as { id: string; text: string } | undefined;
      const last = journal().prepare("select day, time from entries order by rowid desc limit 1").get() as When | undefined;
      return { kept: kept ? { ...kept } : null, last: last ? { ...last } : null };
    },
    keep: async (input: unknown): Promise<null> => {
      const { id, text } = input as Words;
      const db = journal();
      if (text === "") db.prepare("delete from unfinished where id = ?").run(id);
      // A late keep of words that are already an entry must not bring them back as unfinished.
      else if (!saved(db, id)?.words.startsWith(text.trim()))
        db.prepare("insert into unfinished (only, id, words) values (1, ?, ?) on conflict (only) do update set id = excluded.id, words = excluded.words").run(id, text);
      return null;
    },
    save: async (input: unknown): Promise<When> => {
      const { id: draft, text, zone = "" } = input as Words;
      const words = text.trim();
      if (words === "") throw new Error("Nothing to save");
      const db = journal();
      const when = inOneWrite(db, () => {
        // The same id and words sent twice are one entry. The same id with other words is a second one.
        const first = saved(db, draft);
        const id = first === undefined || first.words === words ? draft : `${draft}-${createHash("sha256").update(words).digest("hex").slice(0, 12)}`;
        if (!saved(db, id)) {
          const at = now();
          const { day, time } = stamp(at);
          db.prepare("insert into entries (id, day, time, words, saved_at, zone) values (?, ?, ?, ?, ?, ?)").run(id, day, time, words, at, zone);
        }
        db.prepare("delete from unfinished where id = ?").run(draft);
        const { day, time } = saved(db, id) as When;
        return { day, time };
      });
      if (lastSaveFolder) noteSave(lastSaveFolder, now());
      return when;
    },
    /** One day's entries, first to last, with the nearest days before and after it that have any. */
    day: async (input: unknown): Promise<Day> => {
      const today = stamp(now()).day;
      const day = (input as { day?: string } | null)?.day ?? today;
      const db = journal();
      const rows = db.prepare("select time, words from entries where day = ? order by rowid").all(day) as Day["entries"];
      const near = (sql: string) => (db.prepare(sql).get(day) as { day: string | null }).day;
      return {
        day,
        today,
        entries: rows.map((row) => ({ ...row })),
        before: near("select max(day) as day from entries where day < ?"),
        after: near("select min(day) as day from entries where day > ?"),
      };
    },
  };
}
