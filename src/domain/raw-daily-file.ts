import { wallClockOf } from "./day.ts";
import type { Entry } from "./entry.ts";

/**
 * How one entry looks in the raw daily file: a heading with the Singapore
 * wall-clock time it arrived and the slot it answers, then the body, then a
 * blank line. The file is only ever appended to, so each block ends complete.
 */
export function renderEntry(entry: Entry): string {
  const heading = headingOf(wallClockOf(entry.receivedAt), entry.slotName);
  return `${heading}\n\n${bodyOf(entry)}\n\n`;
}

function headingOf(time: string, slotName: string | undefined): string {
  return slotName === undefined ? `## ${time}` : `## ${time} · ${slotName}`;
}

function bodyOf(entry: Entry): string {
  switch (entry.kind) {
    case "text":
      return entry.text;
    case "audio":
      return entry.transcript;
    case "link":
      return entry.text === undefined
        ? entry.url
        : `${entry.text}\n${entry.url}`;
  }
}

/** One entry as it reads in the raw daily file, before any meaning is taken from it. */
export type EntryBlock = {
  time: string;
  slotName?: string;
  body: string;
};

const HEADING = /^## (\d\d:\d\d)(?: · (\S+))?$/;

/** Reads the raw daily file back into its entries, in the order they arrived. */
export function parseRawDailyFile(text: string): EntryBlock[] {
  const blocks: EntryBlock[] = [];
  let current: { time: string; slotName?: string; lines: string[] } | undefined;
  const close = () => {
    if (current === undefined) return;
    const { lines, ...heading } = current;
    blocks.push({ ...heading, body: lines.join("\n").trim() });
  };
  for (const line of text.split("\n")) {
    const heading = HEADING.exec(line);
    if (heading?.[1] === undefined) {
      current?.lines.push(line);
      continue;
    }
    close();
    current =
      heading[2] === undefined
        ? { time: heading[1], lines: [] }
        : { time: heading[1], slotName: heading[2], lines: [] };
  }
  close();
  return blocks;
}

/** Writes blocks in the raw daily file's shape, so a subset of a day reads like a day. */
export function renderBlocks(blocks: readonly EntryBlock[]): string {
  return blocks
    .map(
      (block) =>
        `${headingOf(block.time, block.slotName)}\n\n${block.body}\n\n`,
    )
    .join("");
}
