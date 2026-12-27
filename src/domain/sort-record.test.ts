import { describe, expect, it } from "vitest";
import { reportLine, type SortRecord } from "./sort-record.ts";
import type { LinearTarget } from "./thought.ts";

const vault = {
  thought: { destination: "vault", time: "09:20", text: "standup" },
  ref: "journal/2026-09-22.md",
} as const;
const journal = {
  thought: { destination: "journal", time: "21:05", text: "tired" },
  ref: "2026-09-22.md",
} as const;

function linear(ref: string, target: LinearTarget) {
  return {
    thought: {
      destination: "linear",
      time: "12:00",
      text: "idea",
      title: "idea",
      target,
    },
    ref,
  } as const;
}

describe("reportLine", () => {
  it("counts vault and journal thoughts and names every Linear issue", () => {
    const record: SortRecord = {
      thoughts: [
        vault,
        vault,
        vault,
        linear("LIFE-52", { kind: "issue", team: "personal" }),
        journal,
        journal,
      ],
      moves: [],
      unmatched: [],
    };

    expect(reportLine(record)).toBe(
      "sorted: 3 to vault, 1 Linear issue LIFE-52, 2 personal",
    );
  });

  it("names comments and unsorted issues apart from new issues", () => {
    const record: SortRecord = {
      thoughts: [
        linear("LIFE-52", { kind: "issue", team: "personal" }),
        linear("ENG-80", { kind: "issue", team: "engineering" }),
        linear("LIFE-40", { kind: "comment", issue: "LIFE-40" }),
        linear("LIFE-53", { kind: "unsorted" }),
      ],
      moves: [],
      unmatched: [],
    };

    expect(reportLine(record)).toBe(
      "sorted: 2 Linear issues LIFE-52, ENG-80, 1 comment on LIFE-40, 1 unsorted LIFE-53",
    );
  });

  it("says what the day's corrections moved and which found nothing", () => {
    const record: SortRecord = {
      thoughts: [],
      moves: [
        { named: "LIFE-52", to: "vault", ref: "journal/2026-09-21.md" },
        { named: '"standup went long"', to: "linear", ref: "LIFE-60" },
      ],
      unmatched: ["LIFE-99"],
    };

    expect(reportLine(record)).toBe(
      'sorted: nothing; moved LIFE-52 to vault, "standup went long" to LIFE-60; no thought matched LIFE-99',
    );
  });
});
