import {
  type Correction,
  nameOf,
  namesThought,
  parseCorrection,
} from "../domain/correction.ts";
import { type Day, dayBefore, dayStateFrom } from "../domain/day.ts";
import {
  type EntryBlock,
  parseRawDailyFile,
  renderBlocks,
} from "../domain/raw-daily-file.ts";
import type {
  Landing,
  SortedThought,
  SortRecord,
} from "../domain/sort-record.ts";
import { moveThought, type Thought, titleFrom } from "../domain/thought.ts";
import type {
  EntryStore,
  EventLog,
  JournalWriter,
  LinearWriter,
  OpenIssue,
  SortRecordStore,
  ThoughtSplitter,
  VaultWriter,
} from "./ports.ts";

export type SortOutcome = {
  record: SortRecord;
  alreadySorted: boolean;
  /** Why the splitter failed, when every entry went to Linear as Unsorted instead. */
  splitFailure?: string;
};

export type SortDay = (day: Day) => Promise<SortOutcome>;

/**
 * The sort run for one day. Applies the day's corrections to earlier records,
 * splits the rest of the raw daily file into thoughts, and puts each thought
 * in its destination. A day that already has a sort record is
 * left alone, so running it twice never writes twice.
 */
export function createSortDay(deps: {
  entryStore: EntryStore;
  eventLog: EventLog;
  thoughtSplitter: ThoughtSplitter;
  vault: VaultWriter;
  linear: LinearWriter;
  journal: JournalWriter;
  sortRecords: SortRecordStore;
}): SortDay {
  function place(day: Day, thought: Thought): Promise<Landing> {
    switch (thought.destination) {
      case "vault":
        return deps.vault.write(day, thought);
      case "linear":
        return deps.linear.write(day, thought);
      case "journal":
        return deps.journal.write(day, thought);
    }
  }

  function takeBack(day: Day, { thought, ...landing }: SortedThought) {
    switch (thought.destination) {
      case "vault":
        return deps.vault.remove(day, thought, landing);
      case "linear":
        return deps.linear.remove(day, thought, landing);
      case "journal":
        return deps.journal.remove(day, thought, landing);
    }
  }

  /**
   * Moves each corrected thought in the most recent record that holds it, up
   * to a week back, and says in `record` what moved.
   */
  async function applyCorrections(
    day: Day,
    corrections: readonly Correction[],
    record: SortRecord,
  ): Promise<void> {
    const records = new Map<Day, SortRecord | undefined>();
    const recordOf = async (earlier: Day) => {
      if (!records.has(earlier)) {
        records.set(earlier, await deps.sortRecords.read(earlier));
      }
      return records.get(earlier);
    };
    const changed = new Set<Day>();

    for (const correction of corrections) {
      const found = await find(correction);
      if (found === undefined) {
        record.unmatched.push(nameOf(correction));
        continue;
      }
      const { earlier, corrected, index, sorted } = found;
      await takeBack(earlier, sorted);
      const thought = moveThought(sorted.thought, correction.to);
      const landing = await place(earlier, thought);
      corrected.thoughts[index] = { thought, ...landing };
      changed.add(earlier);
      record.moves.push({
        named: nameOf(correction),
        to: correction.to,
        ref: landing.ref,
      });
    }

    for (const earlier of changed) {
      const corrected = records.get(earlier);
      if (corrected !== undefined) {
        await deps.sortRecords.write(earlier, corrected);
      }
    }

    async function find(correction: Correction) {
      let earlier = day;
      for (let back = 0; back < CORRECTION_LOOKBACK_DAYS; back += 1) {
        earlier = dayBefore(earlier);
        const corrected = await recordOf(earlier);
        const index =
          corrected?.thoughts.findIndex((sorted) =>
            namesThought(correction, {
              ref: sorted.ref,
              text: sorted.thought.text,
            }),
          ) ?? -1;
        const sorted = corrected?.thoughts[index];
        if (corrected !== undefined && sorted !== undefined) {
          return { earlier, corrected, index, sorted };
        }
      }
      return undefined;
    }
  }

  /**
   * The splitter's thoughts, or one Unsorted thought per entry when it fails,
   * since a day the sort run cannot split is a day it cannot place.
   */
  async function split(
    day: Day,
    entries: readonly EntryBlock[],
    openIssues: readonly OpenIssue[],
  ): Promise<{ thoughts: Thought[]; splitFailure?: string }> {
    try {
      const thoughts = await deps.thoughtSplitter.split({
        rawDailyFile: renderBlocks(entries),
        officeDay: dayStateFrom(await deps.eventLog.read(day)).officeDay,
        openIssues,
      });
      return {
        thoughts: thoughts.map((thought) => onlyOpen(thought, openIssues)),
      };
    } catch (error) {
      return {
        thoughts: entries.map(({ time, body }) => ({
          destination: "linear",
          time,
          text: body,
          title: titleFrom(body),
          target: { kind: "unsorted" },
        })),
        splitFailure: error instanceof Error ? error.message : String(error),
      };
    }
  }

  return async (day) => {
    const existing = await deps.sortRecords.read(day);
    if (existing !== undefined) {
      return { record: existing, alreadySorted: true };
    }

    const corrections: Correction[] = [];
    const entries: EntryBlock[] = [];
    for (const block of parseRawDailyFile(await deps.entryStore.readDay(day))) {
      const correction = parseCorrection(block.body);
      if (correction === undefined) entries.push(block);
      else corrections.push(correction);
    }

    const record: SortRecord = { thoughts: [], moves: [], unmatched: [] };
    if (corrections.length > 0) {
      await applyCorrections(day, corrections, record);
    }
    // Written before anything lands and again after each thought, so a run
    // that dies halfway leaves a record of what landed and a rerun never
    // writes a thought twice.
    await deps.sortRecords.write(day, record);

    if (entries.length === 0) return { record, alreadySorted: false };
    const { thoughts, splitFailure } = await split(
      day,
      entries,
      await deps.linear.openIssues(),
    );
    for (const thought of thoughts) {
      record.thoughts.push({ thought, ...(await place(day, thought)) });
      await deps.sortRecords.write(day, record);
    }
    return splitFailure === undefined
      ? { record, alreadySorted: false }
      : { record, alreadySorted: false, splitFailure };
  };
}

const CORRECTION_LOOKBACK_DAYS = 7;

/** A comment on an issue that is not open becomes a new Personal Life issue. */
function onlyOpen(thought: Thought, openIssues: readonly OpenIssue[]): Thought {
  if (thought.destination !== "linear" || thought.target.kind !== "comment") {
    return thought;
  }
  const { issue } = thought.target;
  if (openIssues.some(({ identifier }) => identifier === issue)) return thought;
  return { ...thought, target: { kind: "issue", team: "personal" } };
}
