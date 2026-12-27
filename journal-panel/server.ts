import type { ExtensionActions } from "@infinitary/contracts";
import { homedir } from "node:os";
import { join } from "node:path";
import { journalIn } from "./journal.ts";

// A placeholder: where the running panel keeps the journal is not published.
export const actions: ExtensionActions = journalIn(join(homedir(), "journal-data"));
