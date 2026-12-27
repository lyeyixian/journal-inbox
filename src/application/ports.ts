import type { Day } from "../domain/day.ts";
import type { Entry } from "../domain/entry.ts";
import type { Event } from "../domain/event.ts";
import type { Landing, SortRecord } from "../domain/sort-record.ts";
import type {
  JournalThought,
  LinearThought,
  Thought,
  VaultThought,
} from "../domain/thought.ts";

// Every port the use cases depend on. Infrastructure holds one adapter per port,
// and entrypoints decide which adapter fills which port.

export interface Clock {
  now(): Date;
}

export interface MessageSender {
  /** Returns the id of the sent message so it can be deleted later. */
  send(text: string): Promise<string>;
  delete(messageId: string): Promise<void>;
}

export interface Transcriber {
  transcribe(audioFile: string): Promise<string>;
}

export interface EntryStore {
  append(entry: Entry): Promise<void>;
  /** The raw daily file for one day. */
  readDay(day: Day): Promise<string>;
}

export interface EventLog {
  append(event: Event): Promise<void>;
  read(day: Day): Promise<Event[]>;
}

/** An open Linear issue a thought might belong to instead of a new one. */
export type OpenIssue = { identifier: string; title: string };

/** Everything the splitter is told about a day besides what the vault holds. */
export type SplitRequest = {
  /** The day's entries, in the raw daily file's shape, corrections left out. */
  rawDailyFile: string;
  officeDay: boolean;
  openIssues: readonly OpenIssue[];
};

export interface ThoughtSplitter {
  /** Splits each entry into thoughts and picks each thought's destination. */
  split(request: SplitRequest): Promise<Thought[]>;
}

/** Puts a thought in one destination for a day, and takes it back for a correction. */
interface ThoughtWriter<T extends Thought> {
  write(day: Day, thought: T): Promise<Landing>;
  remove(day: Day, thought: T, landing: Landing): Promise<void>;
}

export interface VaultWriter extends ThoughtWriter<VaultThought> {}

export interface LinearWriter extends ThoughtWriter<LinearThought> {
  openIssues(): Promise<OpenIssue[]>;
}

export interface JournalWriter extends ThoughtWriter<JournalThought> {}

export interface SortRecordStore {
  /** Undefined when the day has not been sorted. */
  read(day: Day): Promise<SortRecord | undefined>;
  write(day: Day, record: SortRecord): Promise<void>;
}
