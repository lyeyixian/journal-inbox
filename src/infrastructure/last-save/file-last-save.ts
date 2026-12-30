import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { LastSave } from "../../application/ports.ts";

const fileSchema = z.object({ savedAt: z.iso.datetime({ offset: true }) });

/**
 * The small file the journal panel replaces after each save. A file that
 * cannot be read counts as no save: a reminder too many shows the fault,
 * and silence would look like a quiet evening.
 */
export class FileLastSave implements LastSave {
  private readonly file: string;
  private lastProblem: string | undefined;

  constructor(file: string) {
    this.file = file;
  }

  async read(): Promise<Date | undefined> {
    try {
      const text = await readFile(this.file, "utf8");
      const { savedAt } = fileSchema.parse(JSON.parse(text));
      this.lastProblem = undefined;
      return new Date(savedAt);
    } catch (error) {
      const problem = (error as Error).message;
      if (problem !== this.lastProblem) {
        console.error(`cannot read the last save: ${problem}`);
        this.lastProblem = problem;
      }
      return undefined;
    }
  }
}
