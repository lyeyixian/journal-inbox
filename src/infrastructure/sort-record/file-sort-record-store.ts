import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SortRecordStore } from "../../application/ports.ts";
import type { Day } from "../../domain/day.ts";
import type { SortRecord } from "../../domain/sort-record.ts";
import { readIfExists } from "../read-if-exists.ts";

/**
 * One `sort.json` per day folder under the data dir. Each thought and each move
 * sits on its own line, so the file reads like a list when checking a hand run.
 */
export class FileSortRecordStore implements SortRecordStore {
  private readonly dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
  }

  async read(day: Day): Promise<SortRecord | undefined> {
    const text = await readIfExists(this.fileFor(day));
    return text === undefined ? undefined : (JSON.parse(text) as SortRecord);
  }

  async write(day: Day, record: SortRecord): Promise<void> {
    const file = this.fileFor(day);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, render(record));
  }

  private fileFor(day: Day): string {
    return path.join(this.dataDir, day, "sort.json");
  }
}

function render(record: SortRecord): string {
  const list = (items: readonly unknown[]) =>
    items.length === 0
      ? "[]"
      : `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]`;
  return `{
  "thoughts": ${list(record.thoughts)},
  "moves": ${list(record.moves)},
  "unmatched": ${JSON.stringify(record.unmatched)}
}
`;
}
