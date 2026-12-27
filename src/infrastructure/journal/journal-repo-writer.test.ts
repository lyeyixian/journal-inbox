import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JournalRepoWriter } from "./journal-repo-writer.ts";

describe("JournalRepoWriter", () => {
  let repo: string;
  beforeEach(async () => {
    repo = await mkdtemp(path.join(tmpdir(), "journal-inbox-journal-"));
  });
  afterEach(() => rm(repo, { recursive: true, force: true }));

  it("keeps one file per day at the repo root, each thought under its time", async () => {
    const writer = new JournalRepoWriter(repo);

    const landing = await writer.write("2026-09-22", {
      destination: "journal",
      time: "07:10",
      text: "slept badly",
    });
    await writer.write("2026-09-22", {
      destination: "journal",
      time: "21:05",
      text: "dinner with mum\n\nshe liked the new place",
    });

    expect(landing).toEqual({ ref: "2026-09-22.md" });
    expect(await readdir(repo)).toEqual(["2026-09-22.md"]);
    expect(await readFile(path.join(repo, "2026-09-22.md"), "utf8")).toBe(
      `## 07:10

slept badly

## 21:05

dinner with mum

she liked the new place

`,
    );
  });

  it("takes back the thought it wrote and nothing else", async () => {
    const writer = new JournalRepoWriter(repo);
    const moved = {
      destination: "journal",
      time: "07:10",
      text: "moved",
    } as const;
    await writer.write("2026-09-22", moved);
    await writer.write("2026-09-22", {
      destination: "journal",
      time: "21:05",
      text: "kept",
    });

    await writer.remove("2026-09-22", moved);

    expect(await readFile(path.join(repo, "2026-09-22.md"), "utf8")).toBe(
      "## 21:05\n\nkept\n\n",
    );
  });
});
