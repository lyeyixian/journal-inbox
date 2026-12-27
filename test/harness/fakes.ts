// One fake per port in src/application/ports.ts, plus a clock scenarios can set.
// Every fake keeps what it was given in memory, so a scenario can read it back.

import type {
  Clock,
  EntryStore,
  EventLog,
  JournalWriter,
  LinearWriter,
  MessageSender,
  OpenIssue,
  SortRecordStore,
  SplitRequest,
  ThoughtSplitter,
  Transcriber,
  VaultWriter,
} from "../../src/application/ports.ts";
import type { Day } from "../../src/domain/day.ts";
import { dayOf } from "../../src/domain/day.ts";
import type { Entry } from "../../src/domain/entry.ts";
import type { Event } from "../../src/domain/event.ts";
import { renderEntry } from "../../src/domain/raw-daily-file.ts";
import type { Landing, SortRecord } from "../../src/domain/sort-record.ts";
import type {
  JournalThought,
  LinearThought,
  Thought,
  VaultThought,
} from "../../src/domain/thought.ts";

/** Parses a Singapore wall-clock time such as `2026-09-22 12:50`. */
export function singapore(local: string): Date {
  return new Date(`${local.replace(" ", "T")}:00+08:00`);
}

export class FakeClock implements Clock {
  private current: Date;

  constructor(local = "2026-09-22 09:00") {
    this.current = singapore(local);
  }

  now(): Date {
    return new Date(this.current);
  }

  /** Moves to a Singapore wall-clock time such as `2026-09-22 12:50`. */
  set(local: string): void {
    this.current = singapore(local);
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

export class FakeMessageSender implements MessageSender {
  readonly sent: string[] = [];
  /** The id each sent message got, in the order they went out. */
  readonly sentIds: string[] = [];
  readonly deleted: string[] = [];

  async send(text: string): Promise<string> {
    this.sent.push(text);
    const messageId = String(this.sent.length);
    this.sentIds.push(messageId);
    return messageId;
  }

  async delete(messageId: string): Promise<void> {
    this.deleted.push(messageId);
  }
}

export class FakeTranscriber implements Transcriber {
  readonly transcripts = new Map<string, string>();

  async transcribe(audioFile: string): Promise<string> {
    const transcript = this.transcripts.get(audioFile);
    if (transcript === undefined) {
      throw new Error(`No canned transcript for ${audioFile}`);
    }
    return transcript;
  }
}

export class FakeEntryStore implements EntryStore {
  readonly entries: Entry[] = [];

  async append(entry: Entry): Promise<void> {
    this.entries.push(entry);
  }

  async readDay(day: Day): Promise<string> {
    return this.entries
      .filter((entry) => dayOf(entry.receivedAt) === day)
      .map(renderEntry)
      .join("");
  }
}

export class FakeEventLog implements EventLog {
  readonly events: Event[] = [];

  async append(event: Event): Promise<void> {
    this.events.push(event);
  }

  async read(day: Day): Promise<Event[]> {
    return this.events.filter((event) => dayOf(event.at) === day);
  }
}

export class FakeThoughtSplitter implements ThoughtSplitter {
  /** What the next split returns. Scenarios set it instead of relying on an LLM. */
  thoughts: Thought[] = [];
  /** Set to make the next split fail, as a logged-out CLI would. */
  failure: Error | undefined;
  readonly requests: SplitRequest[] = [];

  async split(request: SplitRequest): Promise<Thought[]> {
    this.requests.push(request);
    if (this.failure !== undefined) throw this.failure;
    return this.thoughts;
  }
}

/** A repo folder with one file per day, like the vault journal or the journal repo. */
class FakeDailyFileWriter<T extends Thought> {
  readonly written: { day: Day; thought: T }[] = [];
  private readonly fileOf: (day: Day) => string;

  constructor(fileOf: (day: Day) => string) {
    this.fileOf = fileOf;
  }

  async write(day: Day, thought: T): Promise<Landing> {
    this.written.push({ day, thought });
    return { ref: this.fileOf(day) };
  }

  async remove(day: Day, thought: T): Promise<void> {
    const index = this.written.findIndex(
      (written) => written.day === day && written.thought.text === thought.text,
    );
    if (index !== -1) this.written.splice(index, 1);
  }
}

export class FakeVaultWriter
  extends FakeDailyFileWriter<VaultThought>
  implements VaultWriter
{
  constructor() {
    super((day) => `journal/${day}.md`);
  }
}

export class FakeJournalWriter
  extends FakeDailyFileWriter<JournalThought>
  implements JournalWriter
{
  constructor() {
    super((day) => `${day}.md`);
  }
}

type FakeIssue = {
  identifier: string;
  title: string;
  body: string;
  labels: string[];
};

/** Linear in memory. Issues number from 1 per team, as a fresh team would. */
export class FakeLinearWriter implements LinearWriter {
  /** The open issues the splitter is shown. */
  open: OpenIssue[] = [];
  readonly issues: FakeIssue[] = [];
  readonly comments: { issue: string; body: string }[] = [];
  private readonly commentIds = new Map<
    string,
    { issue: string; body: string }
  >();
  private readonly counters = { LIFE: 0, ENG: 0 };

  async openIssues(): Promise<OpenIssue[]> {
    return this.open;
  }

  async write(_day: Day, thought: LinearThought): Promise<Landing> {
    const { target } = thought;
    if (target.kind === "comment") {
      const comment = { issue: target.issue, body: thought.text };
      this.comments.push(comment);
      const commentId = `comment-${this.comments.length}`;
      this.commentIds.set(commentId, comment);
      return { ref: target.issue, commentId };
    }
    const team =
      target.kind === "issue" && target.team === "engineering" ? "ENG" : "LIFE";
    this.counters[team] += 1;
    const identifier = `${team}-${this.counters[team]}`;
    this.issues.push({
      identifier,
      title: thought.title,
      body: thought.text,
      labels: target.kind === "unsorted" ? ["Unsorted"] : [],
    });
    return { ref: identifier };
  }

  async remove(_day: Day, _thought: LinearThought, landing: Landing) {
    if (landing.commentId !== undefined) {
      const comment = this.commentIds.get(landing.commentId);
      if (comment !== undefined) {
        this.comments.splice(this.comments.indexOf(comment), 1);
      }
      return;
    }
    const index = this.issues.findIndex(
      (issue) => issue.identifier === landing.ref,
    );
    if (index !== -1) this.issues.splice(index, 1);
  }
}

export class FakeSortRecordStore implements SortRecordStore {
  private readonly records = new Map<Day, SortRecord>();

  async read(day: Day): Promise<SortRecord | undefined> {
    const record = this.records.get(day);
    // A copy, as a file would give, so a use case cannot edit what is stored.
    return record === undefined ? undefined : structuredClone(record);
  }

  async write(day: Day, record: SortRecord): Promise<void> {
    this.records.set(day, structuredClone(record));
  }
}
