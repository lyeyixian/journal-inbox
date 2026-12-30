// One fake per port in src/application/ports.ts, plus a clock scenarios can set.
// Every fake keeps what it was given in memory, so a scenario can read it back.

import type { Clock, EventLog, LastSave } from "../../src/application/ports.ts";
import type { Day } from "../../src/domain/day.ts";
import { dayOf } from "../../src/domain/day.ts";
import type { Event } from "../../src/domain/event.ts";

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

export class FakeLastSave implements LastSave {
  private at: Date | undefined;

  savedAt(local: string): void {
    this.at = singapore(local);
  }

  async read(): Promise<Date | undefined> {
    return this.at;
  }
}
