// Every acceptance scenario starts from a world: the ports filled with fakes,
// a clock it can set, and every use case wired over them.

import {
  createHandleEvent,
  type HandleEvent,
} from "../../src/application/handle-event.ts";
import type { LastSave } from "../../src/application/ports.ts";
import { createReminderDue } from "../../src/application/reminder-due.ts";
import { FakeClock, FakeEventLog, FakeLastSave } from "./fakes.ts";

export function createWorld(savedIn?: LastSave) {
  const clock = new FakeClock();
  const eventLog = new FakeEventLog();
  const lastSave = new FakeLastSave();
  const handleEvent: HandleEvent = createHandleEvent({ clock, eventLog });

  const reminderDue = createReminderDue({
    clock,
    eventLog,
    lastSave: savedIn ?? lastSave,
    times: { remindFrom: "19:00", remindAt: "21:00", wroteSince: "17:00" },
  });

  return {
    clock,
    eventLog,
    lastSave,
    handleEvent,
    reminderDue,
  };
}

export type World = ReturnType<typeof createWorld>;
