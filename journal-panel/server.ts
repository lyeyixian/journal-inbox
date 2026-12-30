import type { ExtensionActions } from "@infinitary/contracts";
import { homedir } from "node:os";
import { join } from "node:path";
import { journalIn } from "./journal.ts";

// Placeholders: where the running panel keeps its folders is not published.
export const actions: ExtensionActions = journalIn(
  join(homedir(), "journal-data"),
  Date.now,
  // Outside the journal folder: the reminder program may read this one, and must not read entries.
  join(homedir(), "last-save-data"),
);
