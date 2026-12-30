import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { FileLastSave } from "../../src/infrastructure/last-save/file-last-save.ts";
import { createWorld } from "../harness/world.ts";

// The checks of the approved reminder plan, by their numbers. The world uses
// example times: remind from 19:00, remind at 21:00, wrote since 17:00.

describe("evening reminder", () => {
  it("1: is due at the first unlock in the evening, with nothing saved", async () => {
    const world = createWorld();

    world.clock.set("2026-09-22 19:00");
    await world.handleEvent("mac_unlocked");

    expect(await world.reminderDue()).toEqual(["2026-09-22 mac_unlocked"]);
  });

  it("2: an earlier unlock leaves nothing due until the set time", async () => {
    const world = createWorld();

    world.clock.set("2026-09-22 18:59");
    await world.handleEvent("mac_unlocked");
    expect(await world.reminderDue()).toEqual([]);

    world.clock.set("2026-09-22 20:59");
    expect(await world.reminderDue()).toEqual([]);

    world.clock.set("2026-09-22 21:00");
    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);
  });

  it("3: is due at the set time when no unlock came", async () => {
    const world = createWorld();

    world.clock.set("2026-09-22 21:00");

    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);
  });

  it("4: a save in the evening keeps the whole evening quiet", async () => {
    const world = createWorld();

    world.lastSave.savedAt("2026-09-22 17:00");
    world.clock.set("2026-09-22 19:30");
    await world.handleEvent("mac_unlocked");
    expect(await world.reminderDue()).toEqual([]);

    world.clock.set("2026-09-22 21:00");
    expect(await world.reminderDue()).toEqual([]);
  });

  it("4: a save before then, or on an earlier day, does not", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");

    world.lastSave.savedAt("2026-09-22 16:59");
    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);

    world.lastSave.savedAt("2026-09-21 23:00");
    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);
  });

  it("5: a second unlock and the set time add no second reminder", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 19:10");
    await world.handleEvent("mac_unlocked");
    const first = await world.reminderDue();

    world.clock.set("2026-09-22 20:00");
    await world.handleEvent("mac_unlocked");
    expect(await world.reminderDue()).toEqual(first);

    world.clock.set("2026-09-22 21:00");
    expect(await world.reminderDue()).toEqual(first);
  });

  it("5: an unlock after the set time does not rename that reminder", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");
    const first = await world.reminderDue();

    world.clock.set("2026-09-22 21:00");
    await world.handleEvent("mac_unlocked");
    expect(await world.reminderDue()).toEqual(first);
  });

  it("6: clears once the owner saves", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 21:00");
    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);

    world.lastSave.savedAt("2026-09-22 21:05");

    expect(await world.reminderDue()).toEqual([]);
  });

  it("8: nothing is due at midnight", async () => {
    const world = createWorld();
    world.clock.set("2026-09-22 23:59");
    await world.handleEvent("mac_unlocked");
    expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);

    world.clock.set("2026-09-23 00:00");

    expect(await world.reminderDue()).toEqual([]);
  });

  it.each([
    ["missing", undefined, /ENOENT/],
    ["cut short", '{"savedAt":"2026-09-', /JSON/],
    ["without a time", "{}", /savedAt/],
  ])(
    "9: still comes when the save file is %s, and says why",
    async (_, text, why) => {
      const folder = await mkdtemp(path.join(tmpdir(), "journal-inbox-"));
      onTestFinished(() => rm(folder, { recursive: true, force: true }));
      const file = path.join(folder, "last-save.json");
      if (text !== undefined) await writeFile(file, text);
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      onTestFinished(() => log.mockRestore());
      const world = createWorld(new FileLastSave(file));
      world.clock.set("2026-09-22 21:00");

      expect(await world.reminderDue()).toEqual(["2026-09-22 set_time"]);
      expect(log).toHaveBeenCalledWith(expect.stringMatching(why));
    },
  );
});
