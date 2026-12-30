import type { Day } from "../domain/day.ts";
import type { Event } from "../domain/event.ts";

// Every port the use cases depend on. Infrastructure holds one adapter per port,
// and entrypoints decide which adapter fills which port.

export interface Clock {
  now(): Date;
}

export interface EventLog {
  append(event: Event): Promise<void>;
  read(day: Day): Promise<Event[]>;
}

export interface LastSave {
  /** When the owner last saved in the journal panel, if that can be read. */
  read(): Promise<Date | undefined>;
}
