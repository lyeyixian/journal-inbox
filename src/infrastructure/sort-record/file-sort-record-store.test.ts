import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SortRecord } from "../../domain/sort-record.ts";
import { FileSortRecordStore } from "./file-sort-record-store.ts";

describe("FileSortRecordStore", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "journal-inbox-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const record: SortRecord = {
    thoughts: [
      {
        thought: { destination: "vault", time: "09:20", text: "standup" },
        ref: "journal/2026-09-22.md",
      },
      {
        thought: {
          destination: "linear",
          time: "21:10",
          text: "the Uplift one is on sale",
          title: "Uplift desk on sale",
          target: { kind: "comment", issue: "LIFE-40" },
        },
        ref: "LIFE-40",
        commentId: "c0ffee",
      },
    ],
    moves: [{ named: "LIFE-52", to: "vault", ref: "journal/2026-09-21.md" }],
    unmatched: [],
  };

  it("writes sort.json in the day folder with one line per thought", async () => {
    await new FileSortRecordStore(dir).write("2026-09-22", record);

    const lines = (
      await readFile(path.join(dir, "2026-09-22", "sort.json"), "utf8")
    ).split("\n");
    expect(lines.filter((line) => line.includes('"thought"'))).toHaveLength(2);
    expect(lines.filter((line) => line.includes('"named"'))).toHaveLength(1);
  });

  it("reads back what it wrote, and an unsorted day as undefined", async () => {
    const store = new FileSortRecordStore(dir);
    await store.write("2026-09-22", record);

    expect(await store.read("2026-09-22")).toEqual(record);
    expect(await store.read("2026-09-23")).toBeUndefined();
  });
});
