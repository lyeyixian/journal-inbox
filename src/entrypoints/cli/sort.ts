// Hand-runs the sort run for one day, then sends its report: `pnpm sort 2026-09-17`.
// The day's corrections move thoughts sorted in the week before.

import { LinearClient } from "@linear/sdk";
import { Bot } from "grammy";
import { createSendReport } from "../../application/send-report.ts";
import { createSortDay } from "../../application/sort-day.ts";
import { reportLine } from "../../domain/sort-record.ts";
import { ClaudeCodeSplitter } from "../../infrastructure/claude-code/claude-code-splitter.ts";
import {
  ConfigError,
  loadConfig,
} from "../../infrastructure/config/env-config.ts";
import { FileEntryStore } from "../../infrastructure/entry-store/file-entry-store.ts";
import { FileEventLog } from "../../infrastructure/event-log/file-event-log.ts";
import { JournalRepoWriter } from "../../infrastructure/journal/journal-repo-writer.ts";
import { LinearSdkWriter } from "../../infrastructure/linear/linear-sdk-writer.ts";
import { FileSortRecordStore } from "../../infrastructure/sort-record/file-sort-record-store.ts";
import { TelegramMessageSender } from "../../infrastructure/telegram/telegram-message-sender.ts";
import { VaultJournalWriter } from "../../infrastructure/vault/vault-journal-writer.ts";

async function main(day: string): Promise<void> {
  const config = loadConfig(process.env);
  const sortRecords = new FileSortRecordStore(config.DATA_DIR);
  const sortDay = createSortDay({
    entryStore: new FileEntryStore(config.DATA_DIR),
    eventLog: new FileEventLog(config.DATA_DIR),
    thoughtSplitter: new ClaudeCodeSplitter(config.VAULT_DIR),
    vault: new VaultJournalWriter(config.VAULT_DIR),
    linear: new LinearSdkWriter(
      new LinearClient({ apiKey: config.LINEAR_API_KEY }),
    ),
    journal: new JournalRepoWriter(config.JOURNAL_DIR),
    sortRecords,
  });
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN, {
    client: { apiRoot: config.TELEGRAM_API_ROOT },
  });
  const sendReport = createSendReport({
    sortRecords,
    messageSender: new TelegramMessageSender(bot, config.TELEGRAM_OWNER_ID),
  });

  const { record, alreadySorted, splitFailure } = await sortDay(day);
  if (splitFailure !== undefined) {
    console.error(
      `the splitter failed, so every entry went to Unsorted: ${splitFailure}`,
    );
  }
  if (alreadySorted) {
    console.log(
      `${day} was already sorted, nothing written and no report sent`,
    );
  } else {
    await sendReport(day);
  }
  console.log(reportLine(record));
}

const day = process.argv[2];
if (day === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
  console.error("Usage: pnpm sort YYYY-MM-DD");
  process.exit(1);
}

try {
  await main(day);
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
