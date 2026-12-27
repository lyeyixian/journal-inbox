import { readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";

// Reads the real journal repo from .env and writes nothing to it. The writer's
// unit test covers the file format against a temp folder. This proves the repo
// still holds one file per day and no other structure.
const journalDir = process.env.JOURNAL_DIR;

describe.skipIf(!journalDir)("journal adapter", () => {
  it("holds only day files besides the README", async () => {
    const files = (await readdir(journalDir ?? "")).filter(
      (file) => !file.startsWith(".") && file !== "README.md",
    );
    for (const file of files) expect(file).toMatch(/^\d{4}-\d{2}-\d{2}\.md$/);
  });
});
