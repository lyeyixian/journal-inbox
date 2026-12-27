import { describe, expect, it } from "vitest";
import { ClaudeCodeSplitter, type RunClaude } from "./claude-code-splitter.ts";

/** What `claude -p --output-format json` prints when the run succeeds. */
function succeeded(structured: unknown): string {
  return JSON.stringify({
    type: "result",
    subtype: "success",
    is_error: false,
    result: JSON.stringify(structured),
    structured_output: structured,
  });
}

function thought(fields: Record<string, unknown>) {
  return {
    time: "09:20",
    text: "standup went long",
    destination: "journal",
    wikilink: null,
    team: null,
    title: null,
    matchingIssue: null,
    ...fields,
  };
}

function splitterAnswering(stdout: string) {
  const calls: { args: string[]; input: string; cwd: string }[] = [];
  const run: RunClaude = async (args, input, cwd) => {
    calls.push({ args, input, cwd });
    return stdout;
  };
  return { splitter: new ClaudeCodeSplitter("/vault", run), calls };
}

const REQUEST = {
  rawDailyFile: "## 09:20\n\nstandup went long\n\n",
  officeDay: true,
  openIssues: [{ identifier: "LIFE-40", title: "Buy a standing desk" }],
};

describe("ClaudeCodeSplitter", () => {
  it("runs Claude Code headless in the vault, read-only, with the output pinned to a schema", async () => {
    const { splitter, calls } = splitterAnswering(succeeded({ thoughts: [] }));

    await splitter.split(REQUEST);

    const [call] = calls;
    expect(call?.cwd).toBe("/vault");
    expect(call?.args).toEqual(
      expect.arrayContaining([
        "-p",
        "--output-format",
        "json",
        "--json-schema",
      ]),
    );
    expect(call?.args.join(" ")).toMatch(/--tools Read,Glob,Grep/);
    // The CLI rejects a schema that names draft 2020-12.
    const schema = call?.args[call.args.indexOf("--json-schema") + 1];
    expect(JSON.parse(schema ?? "")).not.toHaveProperty("$schema");
  });

  it("tells Claude the day's entries, whether it was an office day and the open issues", async () => {
    const { splitter, calls } = splitterAnswering(succeeded({ thoughts: [] }));

    await splitter.split(REQUEST);

    const input = calls[0]?.input ?? "";
    expect(input).toContain("## 09:20\n\nstandup went long");
    expect(input).toContain("It was an office day.");
    expect(input).toContain("LIFE-40: Buy a standing desk");
  });

  it("reads each destination back as a thought", async () => {
    const { splitter } = splitterAnswering(
      succeeded({
        thoughts: [
          thought({ destination: "vault", wikilink: "[[acme-payments]]" }),
          thought({ destination: "vault" }),
          thought({
            destination: "linear",
            team: "engineering",
            title: "Bot asks about sleep",
          }),
          thought({
            destination: "linear",
            title: "Desk on sale",
            matchingIssue: "LIFE-40",
          }),
          thought({ destination: "unsorted" }),
          thought({ destination: "journal" }),
        ],
      }),
    );

    expect(await splitter.split(REQUEST)).toEqual([
      {
        destination: "vault",
        time: "09:20",
        text: "standup went long",
        wikilink: "acme-payments",
      },
      { destination: "vault", time: "09:20", text: "standup went long" },
      {
        destination: "linear",
        time: "09:20",
        text: "standup went long",
        title: "Bot asks about sleep",
        target: { kind: "issue", team: "engineering" },
      },
      {
        destination: "linear",
        time: "09:20",
        text: "standup went long",
        title: "Desk on sale",
        target: { kind: "comment", issue: "LIFE-40" },
      },
      {
        destination: "linear",
        time: "09:20",
        text: "standup went long",
        title: "standup went long",
        target: { kind: "unsorted" },
      },
      { destination: "journal", time: "09:20", text: "standup went long" },
    ]);
  });

  it("files a Linear thought with no team under Personal Life", async () => {
    const { splitter } = splitterAnswering(
      succeeded({
        thoughts: [thought({ destination: "linear", title: "Call the bank" })],
      }),
    );

    expect(await splitter.split(REQUEST)).toMatchObject([
      { target: { kind: "issue", team: "personal" } },
    ]);
  });

  it("fails loudly when Claude Code reports an error", async () => {
    const { splitter } = splitterAnswering(
      JSON.stringify({ is_error: true, result: "Not logged in" }),
    );

    await expect(splitter.split(REQUEST)).rejects.toThrow(/Not logged in/);
  });

  it("fails loudly when the output does not fit the schema", async () => {
    const { splitter } = splitterAnswering(
      succeeded({ thoughts: [{ text: "no destination" }] }),
    );

    await expect(splitter.split(REQUEST)).rejects.toThrow();
  });
});
