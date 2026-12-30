import { describe, expect, it } from "vitest";
import { singapore } from "../harness/fakes.ts";
import { createWorld } from "../harness/world.ts";

// Scenarios read as given, when, then. Times are Singapore wall clock.

describe("event intake", () => {
  it("logs a mac_unlocked event with the time it arrived", async () => {
    const world = createWorld();

    // given it is 21:00
    world.clock.set("2026-09-22 21:00");

    // when the MacBook reports an unlock
    await world.handleEvent("mac_unlocked");

    // then the day's event log holds it, stamped with that time
    expect(world.eventLog.events).toEqual([
      { name: "mac_unlocked", at: singapore("2026-09-22 21:00") },
    ]);
  });
});
