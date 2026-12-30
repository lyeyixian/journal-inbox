// Every acceptance scenario starts from a world: the ports filled with fakes,
// a clock it can set, and every use case wired over them.

import {
  createHandleEvent,
  type HandleEvent,
} from "../../src/application/handle-event.ts";
import { FakeClock, FakeEventLog } from "./fakes.ts";

export function createWorld() {
  const clock = new FakeClock();
  const eventLog = new FakeEventLog();
  const handleEvent: HandleEvent = createHandleEvent({ clock, eventLog });

  return {
    clock,
    eventLog,
    handleEvent,
  };
}

export type World = ReturnType<typeof createWorld>;
