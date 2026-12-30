import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileLastSave } from "./file-last-save.ts";

describe("FileLastSave", () => {
  let file: string;
  beforeEach(async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "journal-inbox-"));
    file = path.join(folder, "last-save.json");
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(path.dirname(file), { recursive: true, force: true });
  });

  it("reads the time in the form the journal panel writes", async () => {
    await writeFile(file, '{"savedAt":"2026-09-22T18:05:33+08:00"}');

    expect(await new FileLastSave(file).read()).toEqual(
      new Date("2026-09-22T10:05:33Z"),
    );
  });

  // Infinitary asks once a minute, so a line for each question would bury the log.
  it("says why once, and again only after the file was readable", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const lastSave = new FileLastSave(file);

    await lastSave.read();
    await lastSave.read();
    expect(log).toHaveBeenCalledTimes(1);

    await writeFile(file, '{"savedAt":"2026-09-22T18:05:33+08:00"}');
    await lastSave.read();
    await rm(file);
    await lastSave.read();
    expect(log).toHaveBeenCalledTimes(2);
  });
});
