import { spawn } from "node:child_process";
import { z } from "zod";
import type { SplitRequest, ThoughtSplitter } from "../../application/ports.ts";
import { type Thought, titleFrom } from "../../domain/thought.ts";
import { promptFor } from "./splitter-prompt.ts";

/** Runs the `claude` CLI in `cwd` with `input` on stdin and resolves with stdout. */
export type RunClaude = (
  args: string[],
  input: string,
  cwd: string,
) => Promise<string>;

// Flat rather than a union per destination: every field is always present, so
// the model never has to pick a branch of the schema before it has decided.
const splitterOutput = z.object({
  thoughts: z.array(
    z.object({
      time: z.string().regex(/^\d\d:\d\d$/),
      text: z.string().min(1),
      destination: z.enum(["vault", "linear", "journal", "unsorted"]),
      wikilink: z
        .string()
        .nullable()
        .describe("vault only: slug of the role or project note"),
      team: z
        .enum(["personal", "engineering"])
        .nullable()
        .describe("linear only"),
      title: z.string().nullable().describe("linear only: short issue title"),
      matchingIssue: z
        .string()
        .nullable()
        .describe("linear only: identifier of the open issue it belongs to"),
    }),
  ),
});

type SplitterOutput = z.infer<typeof splitterOutput>;

/** The CLI's validator does not know draft 2020-12, so the schema names no draft. */
function jsonSchemaFor(schema: z.ZodType): object {
  const { $schema: _draft, ...rest } = z.toJSONSchema(schema);
  return rest;
}

const ARGS = [
  "-p",
  "--output-format",
  "json",
  "--json-schema",
  JSON.stringify(jsonSchemaFor(splitterOutput)),
  // Enough to read role and project notes, and nothing that writes.
  "--tools",
  "Read,Glob,Grep",
  "--allowedTools",
  "Read,Glob,Grep",
  "--no-session-persistence",
];

/**
 * Splits a day with Claude Code in headless mode on the existing subscription.
 * It runs inside the vault folder, so it reads the real role and project notes
 * when guessing a wikilink.
 */
export class ClaudeCodeSplitter implements ThoughtSplitter {
  private readonly vaultDir: string;
  private readonly run: RunClaude;

  constructor(vaultDir: string, run: RunClaude = runClaudeCli) {
    this.vaultDir = vaultDir;
    this.run = run;
  }

  async split(request: SplitRequest): Promise<Thought[]> {
    const stdout = await this.run(ARGS, promptFor(request), this.vaultDir);
    const result = JSON.parse(stdout) as {
      is_error?: boolean;
      result?: string;
      structured_output?: unknown;
    };
    if (result.is_error === true) {
      throw new Error(`Claude Code failed: ${result.result ?? stdout}`);
    }
    return splitterOutput
      .parse(result.structured_output)
      .thoughts.map(toThought);
  }
}

function toThought(raw: SplitterOutput["thoughts"][number]): Thought {
  const { time, text } = raw;
  switch (raw.destination) {
    case "vault": {
      const wikilink = raw.wikilink?.replace(/^\[\[|\]\]$|\.md$/g, "").trim();
      return wikilink
        ? { destination: "vault", time, text, wikilink }
        : { destination: "vault", time, text };
    }
    case "linear":
      return {
        destination: "linear",
        time,
        text,
        title: raw.title ?? titleFrom(text),
        target: raw.matchingIssue
          ? { kind: "comment", issue: raw.matchingIssue }
          : { kind: "issue", team: raw.team ?? "personal" },
      };
    case "unsorted":
      return {
        destination: "linear",
        time,
        text,
        title: raw.title ?? titleFrom(text),
        target: { kind: "unsorted" },
      };
    case "journal":
      return { destination: "journal", time, text };
  }
}

const TEN_MINUTES = 10 * 60 * 1000;

function runClaudeCli(args: string[], input: string, cwd: string) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn("claude", args, { cwd, timeout: TEN_MINUTES });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      // A failed run still prints its JSON result, which names the cause.
      if (code === 0 || stdout.trim().startsWith("{")) resolve(stdout);
      else reject(new Error(`claude exited with ${code}: ${stderr}`));
    });
    child.stdin.end(input);
  });
}
