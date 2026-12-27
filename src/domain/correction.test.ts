import { describe, expect, it } from "vitest";
import { parseCorrection } from "./correction.ts";

describe("parseCorrection", () => {
  it.each([
    ["LIFE-52 should be vault", { ref: "LIFE-52" }, "vault"],
    ["life-52 should go to the journal.", { ref: "LIFE-52" }, "journal"],
    ["ENG-7 should be personal", { ref: "ENG-7" }, "journal"],
    [
      '"standup went long" should be linear',
      { quote: "standup went long" },
      "linear",
    ],
    [
      "“the gym was empty” should be vault",
      { quote: "the gym was empty" },
      "vault",
    ],
  ])("reads %j", (body, target, to) => {
    expect(parseCorrection(body)).toEqual({ ...target, to });
  });

  it.each([
    "I should be vaulting more often",
    "LIFE-52 should be somewhere else",
    "the idea in LIFE-52 should be vault-worthy, let me think",
  ])("leaves %j as an ordinary entry", (body) => {
    expect(parseCorrection(body)).toBeUndefined();
  });
});
