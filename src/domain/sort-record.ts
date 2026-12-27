import type { Destination, Thought } from "./thought.ts";

/**
 * Where a writer put a thought. `ref` is what the report and a correction name:
 * a Linear identifier, or a file path inside the vault or journal repo.
 * `commentId` is set when the thought became a comment, so it can be taken back.
 */
export type Landing = { ref: string; commentId?: string };

export type SortedThought = { thought: Thought } & Landing;

/** A correction applied during this run against the previous day's record. */
export type Move = {
  /** How the correction named the thought: an issue identifier or a quote. */
  named: string;
  to: Destination;
  /** Where the thought landed after the move. */
  ref: string;
};

/** What one sort run did, written as `sort.json` in the day folder. */
export type SortRecord = {
  thoughts: SortedThought[];
  moves: Move[];
  /** Corrections that named no thought in the previous day's record. */
  unmatched: string[];
};

/** The morning report: one line naming every destination the run used. */
export function reportLine(record: SortRecord): string {
  const sorted = sortedParts(record.thoughts);
  let line = `sorted: ${sorted.length === 0 ? "nothing" : sorted.join(", ")}`;
  if (record.moves.length > 0) {
    line += `; moved ${record.moves.map(moveText).join(", ")}`;
  }
  if (record.unmatched.length > 0) {
    line += `; no thought matched ${record.unmatched.join(", ")}`;
  }
  return line;
}

function sortedParts(thoughts: readonly SortedThought[]): string[] {
  const refsOf = (keep: (thought: Thought) => boolean) =>
    thoughts.filter((sorted) => keep(sorted.thought)).map(({ ref }) => ref);
  const linearKind = (kind: string) => (thought: Thought) =>
    thought.destination === "linear" && thought.target.kind === kind;

  const vault = refsOf((thought) => thought.destination === "vault").length;
  const issues = refsOf(linearKind("issue"));
  const comments = refsOf(linearKind("comment"));
  const unsorted = refsOf(linearKind("unsorted"));
  const journal = refsOf((thought) => thought.destination === "journal").length;

  const parts: string[] = [];
  if (vault > 0) parts.push(`${vault} to vault`);
  if (issues.length > 0) {
    const noun = issues.length === 1 ? "Linear issue" : "Linear issues";
    parts.push(`${issues.length} ${noun} ${issues.join(", ")}`);
  }
  if (comments.length > 0) {
    const noun = comments.length === 1 ? "comment" : "comments";
    parts.push(`${comments.length} ${noun} on ${comments.join(", ")}`);
  }
  if (unsorted.length > 0) {
    parts.push(`${unsorted.length} unsorted ${unsorted.join(", ")}`);
  }
  if (journal > 0) parts.push(`${journal} personal`);
  return parts;
}

function moveText(move: Move): string {
  return `${move.named} to ${move.to === "linear" ? move.ref : move.to}`;
}
