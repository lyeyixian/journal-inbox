import { dayOf, wallClockOf } from "./day.ts";
import type { Event } from "./event.ts";

/** Wall-clock times of one day, `HH:MM`. */
export type ReminderTimes = {
  remindFrom: string;
  remindAt: string;
  wroteSince: string;
};

/** The reminder due at `now`, as the lines the reminder_due tool answers. */
export function dueReminder(input: {
  now: Date;
  events: Event[];
  lastSave: Date | undefined;
  times: ReminderTimes;
}): string[] {
  const { now, events, lastSave, times } = input;
  const today = dayOf(now);

  if (
    lastSave &&
    dayOf(lastSave) === today &&
    wallClockOf(lastSave) >= times.wroteSince
  ) {
    return [];
  }

  const unlocked = events.some(
    (event) =>
      event.name === "mac_unlocked" &&
      wallClockOf(event.at) >= times.remindFrom &&
      // From the set time on the answer is set_time's, so that a later unlock
      // cannot change it and bring a second reminder.
      wallClockOf(event.at) < times.remindAt,
  );
  if (unlocked) return [`${today} mac_unlocked`];
  if (wallClockOf(now) >= times.remindAt) return [`${today} set_time`];
  return [];
}
