import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./env-config.ts";

const complete = {
  PORT: "8080",
  MCP_PORT: "8081",
  DATA_DIR: "/data",
  EVENT_INTAKE_SECRET: "secret",
  REMIND_FROM: "19:00",
  REMIND_AT: "21:00",
  WROTE_SINCE: "17:00",
  LAST_SAVE_FILE: "/last-save/last-save.json",
};

describe("loadConfig", () => {
  it("parses a complete env", () => {
    expect(loadConfig(complete)).toEqual({
      PORT: 8080,
      MCP_PORT: 8081,
      DATA_DIR: "/data",
      EVENT_INTAKE_SECRET: "secret",
      REMIND_FROM: "19:00",
      REMIND_AT: "21:00",
      WROTE_SINCE: "17:00",
      LAST_SAVE_FILE: "/last-save/last-save.json",
    });
  });

  it.each(Object.keys(complete))("refuses to load without %s", (key) => {
    const env = { ...complete, [key]: undefined };
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(key);
  });

  // The rules compare times as text, so "9:00" would sort after "21:00".
  it.each(["9:00", "21.00", "24:00"])("refuses the time %s", (time) => {
    expect(() => loadConfig({ ...complete, REMIND_AT: time })).toThrow(
      "REMIND_AT",
    );
  });

  it("treats an empty value as missing", () => {
    expect(() => loadConfig({ ...complete, EVENT_INTAKE_SECRET: "" })).toThrow(
      ConfigError,
    );
  });
});
