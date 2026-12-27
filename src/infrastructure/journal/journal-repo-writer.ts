import { appendFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { JournalWriter } from "../../application/ports.ts";
import type { Day } from "../../domain/day.ts";
import { renderBlocks } from "../../domain/raw-daily-file.ts";
import type { Landing } from "../../domain/sort-record.ts";
import type { JournalThought } from "../../domain/thought.ts";
import { readIfExists } from "../read-if-exists.ts";

/**
 * Writes thoughts to the personal journal repo: one `<day>.md` per Singapore
 * day at the root and no other structure. Each thought sits under the time of
 * the entry it came from. Nothing is committed.
 */
export class JournalRepoWriter implements JournalWriter {
  private readonly repoDir: string;

  constructor(repoDir: string) {
    this.repoDir = repoDir;
  }

  async write(day: Day, thought: JournalThought): Promise<Landing> {
    await mkdir(this.repoDir, { recursive: true });
    await appendFile(this.fileFor(day), blockFor(thought));
    return { ref: `${day}.md` };
  }

  async remove(day: Day, thought: JournalThought): Promise<void> {
    const file = this.fileFor(day);
    const current = await readIfExists(file);
    if (current === undefined) return;
    await writeFile(file, current.replace(blockFor(thought), ""));
  }

  private fileFor(day: Day): string {
    return path.join(this.repoDir, `${day}.md`);
  }
}

/** The same shape as the raw daily file, one block per thought. */
function blockFor(thought: JournalThought): string {
  return renderBlocks([{ time: thought.time, body: thought.text }]);
}
