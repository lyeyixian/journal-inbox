import type { Destination } from "./thought.ts";

/**
 * An entry saying a thought went to the wrong destination. It names the thought
 * by the Linear issue it landed in, or by quoting a piece of its words.
 */
export type Correction = ({ ref: string } | { quote: string }) & {
  to: Destination;
};

// The whole entry must be the correction, so a thought that merely says
// "should be" stays a thought.
const CORRECTION =
  /^\s*(?:([A-Za-z]+-\d+)|["“]([^"”]+)["”])\s+should (?:be|go to)\s+(?:the\s+)?(vault|linear|journal|personal)\s*\.?\s*$/i;

/** The report calls the journal "personal", so a correction may too. */
const DESTINATION_WORDS: Record<string, Destination> = {
  vault: "vault",
  linear: "linear",
  journal: "journal",
  personal: "journal",
};

/** How the report shows what a correction named: the identifier, or the quote in quotes. */
export function nameOf(correction: Correction): string {
  return "ref" in correction ? correction.ref : `"${correction.quote}"`;
}

/** Whether a correction names the thought that landed at `ref` with these words. */
export function namesThought(
  correction: Correction,
  landed: { ref: string; text: string },
): boolean {
  if ("ref" in correction) return landed.ref === correction.ref;
  return landed.text.toLowerCase().includes(correction.quote.toLowerCase());
}

export function parseCorrection(body: string): Correction | undefined {
  const match = CORRECTION.exec(body);
  if (match === null) return undefined;
  const [, ref, quote, word] = match;
  const to = DESTINATION_WORDS[word?.toLowerCase() ?? ""];
  if (to === undefined) return undefined;
  if (ref !== undefined) return { ref: ref.toUpperCase(), to };
  if (quote !== undefined) return { quote, to };
  return undefined;
}
