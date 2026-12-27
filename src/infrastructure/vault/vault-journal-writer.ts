import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { VaultWriter } from "../../application/ports.ts";
import type { Day } from "../../domain/day.ts";
import type { Landing } from "../../domain/sort-record.ts";
import type { VaultThought } from "../../domain/thought.ts";
import { readIfExists } from "../read-if-exists.ts";

const FRONTMATTER = "---\nfolded: false\n---\n";
const FOLDED_HEADING = /^## Folded$/m;

/**
 * Writes thoughts to the experience vault the way its README asks: one raw `- `
 * bullet per thought in `journal/<day>.md`, with a wikilink to the role or
 * project note when the splitter guessed one. Nothing is committed; the vault's
 * owner reviews the diff.
 */
export class VaultJournalWriter implements VaultWriter {
  private readonly vaultDir: string;

  constructor(vaultDir: string) {
    this.vaultDir = vaultDir;
  }

  async write(day: Day, thought: VaultThought): Promise<Landing> {
    const file = this.fileFor(day);
    const current = (await readIfExists(file)) ?? FRONTMATTER;
    // New bullets are pending, so they go above `## Folded`, and the day is
    // no longer fully folded.
    const pending = current.replace(/^folded: true$/m, "folded: false");
    const bullet = bulletFor(thought);
    const folded = FOLDED_HEADING.exec(pending);
    const next =
      folded === null
        ? `${withTrailingNewline(pending)}${bullet}`
        : `${pending.slice(0, folded.index)}${bullet}${pending.slice(folded.index)}`;
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, next);
    return { ref: path.posix.join("journal", `${day}.md`) };
  }

  async remove(day: Day, thought: VaultThought): Promise<void> {
    const file = this.fileFor(day);
    const current = await readIfExists(file);
    if (current === undefined) return;
    await writeFile(file, current.replace(bulletFor(thought), ""));
  }

  private fileFor(day: Day): string {
    return path.join(this.vaultDir, "journal", `${day}.md`);
  }
}

/** One bullet, however many lines the thought runs to. Blank lines would end it. */
function bulletFor(thought: VaultThought): string {
  const lines = thought.text.split("\n").filter((line) => line.trim() !== "");
  const link =
    thought.wikilink === undefined ? "" : ` → [[${thought.wikilink}]]`;
  return `- ${thought.time} ${lines.join("\n  ")}${link}\n`;
}

function withTrailingNewline(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}
