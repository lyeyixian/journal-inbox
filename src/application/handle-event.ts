import type { Clock, EventLog } from "./ports.ts";

export type HandleEvent = (eventName: string) => Promise<void>;

/** Logs an event from a device with the time it arrived. */
export function createHandleEvent(deps: {
  clock: Clock;
  eventLog: EventLog;
}): HandleEvent {
  return async (eventName) => {
    await deps.eventLog.append({ name: eventName, at: deps.clock.now() });
  };
}
