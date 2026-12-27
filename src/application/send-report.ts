import type { Day } from "../domain/day.ts";
import { reportLine } from "../domain/sort-record.ts";
import type { MessageSender, SortRecordStore } from "./ports.ts";

export type SendReport = (day: Day) => Promise<void>;

/** Sends the one-line report for a sorted day. A day never sorted sends nothing. */
export function createSendReport(deps: {
  sortRecords: SortRecordStore;
  messageSender: MessageSender;
}): SendReport {
  return async (day) => {
    const record = await deps.sortRecords.read(day);
    if (record === undefined) return;
    await deps.messageSender.send(reportLine(record));
  };
}
