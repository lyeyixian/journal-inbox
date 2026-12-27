import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VaultJournalWriter } from "./vault-journal-writer.ts";

describe("VaultJournalWriter", () => {
  let vault: string;
  const file = () => path.join(vault, "journal", "2026-09-22.md");
  beforeEach(async () => {
    vault = await mkdtemp(path.join(tmpdir(), "journal-inbox-vault-"));
  });
  afterEach(() => rm(vault, { recursive: true, force: true }));

  it("starts the day's journal file with the fold frontmatter and one bullet per thought", async () => {
    const writer = new VaultJournalWriter(vault);

    const landing = await writer.write("2026-09-22", {
      destination: "vault",
      time: "18:05",
      text: "shipped the export screen, had to redo the layout",
      wikilink: "acme-payments",
    });
    await writer.write("2026-09-22", {
      destination: "vault",
      time: "19:30",
      text: "a teammate liked the new checklist",
    });

    expect(landing).toEqual({ ref: "journal/2026-09-22.md" });
    expect(await readFile(file(), "utf8")).toBe(`---
folded: false
---
- 18:05 shipped the export screen, had to redo the layout → [[acme-payments]]
- 19:30 a teammate liked the new checklist
`);
  });

  it("keeps a thought over several lines as one bullet", async () => {
    await new VaultJournalWriter(vault).write("2026-09-22", {
      destination: "vault",
      time: "18:05",
      text: "moved the files on Saturday\n\nthe new laptop is still pending",
    });

    expect(await readFile(file(), "utf8")).toContain(
      "- 18:05 moved the files on Saturday\n  the new laptop is still pending\n",
    );
  });

  it("adds to a folded day above its Folded section and marks it pending again", async () => {
    await mkdir(path.dirname(file()), { recursive: true });
    await writeFile(
      file(),
      `---
folded: true
---
## Folded
- 14:20 shipped the search page ✓ → [[acme-payments]]`,
    );

    await new VaultJournalWriter(vault).write("2026-09-22", {
      destination: "vault",
      time: "18:05",
      text: "standup went long again",
    });

    expect(await readFile(file(), "utf8")).toBe(`---
folded: false
---
- 18:05 standup went long again
## Folded
- 14:20 shipped the search page ✓ → [[acme-payments]]`);
  });

  it("takes back the bullet it wrote and nothing else", async () => {
    const writer = new VaultJournalWriter(vault);
    const kept = {
      destination: "vault",
      time: "09:00",
      text: "kept",
    } as const;
    const moved = {
      destination: "vault",
      time: "18:05",
      text: "moved",
      wikilink: "garden-planner",
    } as const;
    await writer.write("2026-09-22", kept);
    await writer.write("2026-09-22", moved);

    await writer.remove("2026-09-22", moved);

    expect(await readFile(file(), "utf8")).toBe(`---
folded: false
---
- 09:00 kept
`);
  });
});
