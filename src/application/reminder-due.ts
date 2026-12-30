import { dayOf } from "../domain/day.ts";
import { dueReminder, type ReminderTimes } from "../domain/reminder.ts";
import type { Clock, EventLog, LastSave } from "./ports.ts";

export type ReminderDue = () => Promise<string[]>;

export function createReminderDue(deps: {
  clock: Clock;
  eventLog: EventLog;
  lastSave: LastSave;
  times: ReminderTimes;
}): ReminderDue {
  return async () => {
    const now = deps.clock.now();
    const events = await deps.eventLog.read(dayOf(now));
    const lastSave = await deps.lastSave.read();
    return dueReminder({ now, events, lastSave, times: deps.times });
  };
}
