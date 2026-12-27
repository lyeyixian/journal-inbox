export type Destination = "vault" | "linear" | "journal";

export type LinearTeam = "personal" | "engineering";

/**
 * Where a Linear thought goes. A new issue in a team, a comment on an open
 * issue it matches, or a Personal Life issue labelled Unsorted when the sort
 * run could not place it.
 */
export type LinearTarget =
  | { kind: "issue"; team: LinearTeam }
  | { kind: "comment"; issue: string }
  | { kind: "unsorted" };

/**
 * One atomic idea, observation or feeling split out of an entry during the sort run.
 * `time` is the Singapore wall-clock time of the entry it came from, `HH:MM`.
 * `text` keeps the owner's words.
 */
export type Thought =
  | {
      destination: "vault";
      time: string;
      text: string;
      /** Slug of the role or project note it is about, when the splitter could tell. */
      wikilink?: string;
    }
  | {
      destination: "linear";
      time: string;
      text: string;
      title: string;
      target: LinearTarget;
    }
  | { destination: "journal"; time: string; text: string };

export type VaultThought = Extract<Thought, { destination: "vault" }>;
export type LinearThought = Extract<Thought, { destination: "linear" }>;
export type JournalThought = Extract<Thought, { destination: "journal" }>;

const TITLE_LENGTH = 60;

/**
 * The same words sent somewhere else, for a correction. A thought moved to
 * Linear becomes a new Personal Life issue titled after its first line.
 */
export function moveThought(thought: Thought, to: Destination): Thought {
  const { time, text } = thought;
  switch (to) {
    case "vault":
      return { destination: "vault", time, text };
    case "journal":
      return { destination: "journal", time, text };
    case "linear":
      return {
        destination: "linear",
        time,
        text,
        title: titleFrom(text),
        target: { kind: "issue", team: "personal" },
      };
  }
}

/** A title from the first line of a thought, short enough for an issue list. */
export function titleFrom(text: string): string {
  const firstLine = text.trim().split("\n")[0] ?? "";
  return firstLine.length <= TITLE_LENGTH
    ? firstLine
    : `${firstLine.slice(0, TITLE_LENGTH - 1).trimEnd()}…`;
}
