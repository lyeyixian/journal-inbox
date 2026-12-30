import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./env-config.ts";

const complete = {
  PORT: "8080",
  MCP_PORT: "8081",
  DATA_DIR: "/data",
  EVENT_INTAKE_SECRET: "secret",
};

describe("loadConfig", () => {
  it("parses a complete env", () => {
    expect(loadConfig(complete)).toEqual({
      PORT: 8080,
      MCP_PORT: 8081,
      DATA_DIR: "/data",
      EVENT_INTAKE_SECRET: "secret",
    });
  });

  it.each(Object.keys(complete))("refuses to load without %s", (key) => {
    const env = { ...complete, [key]: undefined };
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(key);
  });

  it("treats an empty value as missing", () => {
    expect(() => loadConfig({ ...complete, EVENT_INTAKE_SECRET: "" })).toThrow(
      ConfigError,
    );
  });
});
