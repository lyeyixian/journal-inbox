import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ClaudeCodeSplitter } from "../../src/infrastructure/claude-code/claude-code-splitter.ts";

// Runs the real Claude Code CLI on the logged-in subscription, against a temp
// vault holding one role note. Proves the flags, the schema and the parsing.
const hasClaude = spawnSync("claude", ["--version"]).status === 0;

describe.skipIf(!hasClaude)("claude-code adapter", () => {
  let vault: string;
  beforeEach(async () => {
    vault = await mkdtemp(path.join(tmpdir(), "journal-inbox-vault-"));
    await mkdir(path.join(vault, "roles"));
    await writeFile(
      path.join(vault, "roles", "acme-payments.md"),
      "---\ntype: role\ncompany: Acme\nteam: Payments\nend: null\n---\n## Context\nBackend engineer on the payments settlement service.\n",
    );
  });
  afterEach(() => rm(vault, { recursive: true, force: true }));

  it("splits a two-topic entry and links the work thought to the role note", async () => {
    const thoughts = await new ClaudeCodeSplitter(vault).split({
      rawDailyFile:
        "## 19:30\n\nthe settlement batch at work failed again and I had to rerun it by hand for the Acme payments team. separately, my knee hurts after this morning's run and I feel a bit down about it\n\n",
      officeDay: true,
      openIssues: [],
    });

    expect(thoughts.length).toBeGreaterThanOrEqual(2);
    expect(thoughts).toContainEqual(
      expect.objectContaining({
        destination: "vault",
        wikilink: "acme-payments",
        time: "19:30",
      }),
    );
    expect(thoughts).toContainEqual(
      expect.objectContaining({ destination: "journal" }),
    );
  }, 300_000);
});
