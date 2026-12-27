import { describe, expect, it } from "vitest";
import { parseRawDailyFile, renderBlocks } from "./raw-daily-file.ts";

const FILE = `## 09:20

standup went long again

## 21:05 · after_shower

Never Gonna Give You Up

watch the dance
https://youtu.be/dQw4w9WgXcQ

`;

describe("parseRawDailyFile", () => {
  it("reads each entry back as its heading and body, blank lines inside a body kept", () => {
    expect(parseRawDailyFile(FILE)).toEqual([
      { time: "09:20", body: "standup went long again" },
      {
        time: "21:05",
        slotName: "after_shower",
        body: "Never Gonna Give You Up\n\nwatch the dance\nhttps://youtu.be/dQw4w9WgXcQ",
      },
    ]);
  });

  it("reads an empty file as no entries", () => {
    expect(parseRawDailyFile("")).toEqual([]);
  });

  it("renders the blocks back to the same file", () => {
    expect(renderBlocks(parseRawDailyFile(FILE))).toBe(FILE);
  });
});
