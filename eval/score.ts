// Scores the real ThoughtSplitter against the hand-labelled cases in eval/cases.
// See eval/README.md for the case format. Run with `pnpm eval`.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { dayStateFrom } from "../src/domain/day.ts";
import type { Destination } from "../src/domain/thought.ts";
import { ClaudeCodeSplitter } from "../src/infrastructure/claude-code/claude-code-splitter.ts";
import { FileEventLog } from "../src/infrastructure/event-log/file-event-log.ts";

const DESTINATIONS: readonly Destination[] = ["vault", "linear", "journal"];
const casesDir = path.join(import.meta.dirname, "cases");

/** A thought as a label or a split gives it. Only the destination is scored. */
type Labelled = { text: string; destination: Destination };

// Each case folder is named after its day, so the cases folder reads like the
// data dir and a case may carry the day's events.jsonl for the office day.
type Case = {
  name: string;
  entries: string;
  officeDay: boolean;
  expected: Labelled[];
};

async function loadCases(): Promise<Case[]> {
  const names = (await readdir(casesDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return Promise.all(
    names.map(async (name) => ({
      name,
      entries: await readFile(path.join(casesDir, name, "entries.md"), "utf8"),
      officeDay: dayStateFrom(await new FileEventLog(casesDir).read(name))
        .officeDay,
      expected: JSON.parse(
        await readFile(path.join(casesDir, name, "expected.json"), "utf8"),
      ) as Labelled[],
    })),
  );
}

function countByDestination(thoughts: Labelled[]): Record<Destination, number> {
  const counts = { vault: 0, linear: 0, journal: 0 };
  for (const thought of thoughts) counts[thought.destination] += 1;
  return counts;
}

export function casePasses(expected: Labelled[], actual: Labelled[]): boolean {
  const want = countByDestination(expected);
  const got = countByDestination(actual);
  return DESTINATIONS.every(
    (destination) => want[destination] === got[destination],
  );
}

async function main(): Promise<void> {
  const cases = await loadCases();
  if (cases.length === 0) {
    console.log("0 cases in eval/cases, nothing to score");
    return;
  }

  const vaultDir = process.env.VAULT_DIR;
  if (!vaultDir) throw new Error("Set VAULT_DIR to the experience vault.");
  const splitter = new ClaudeCodeSplitter(vaultDir);
  let passed = 0;
  for (const { name, entries, officeDay, expected } of cases) {
    // Cases are labelled without open issues, so the splitter sees none.
    const actual = await splitter.split({
      rawDailyFile: entries,
      officeDay,
      openIssues: [],
    });
    if (casePasses(expected, actual)) {
      passed += 1;
      continue;
    }
    console.log(
      `${name}: expected ${JSON.stringify(countByDestination(expected))}, got ${JSON.stringify(countByDestination(actual))}`,
    );
  }
  console.log(`score: ${passed}/${cases.length} cases pass`);
}

await main();
