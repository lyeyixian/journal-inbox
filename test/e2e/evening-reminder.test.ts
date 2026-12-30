import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startProgram } from "./program.ts";

// The checks of the approved reminder plan that need the real program, by their
// numbers. Times are examples.

const text = (answer: string) => [{ type: "text", text: answer }];

function statusFor(port: number, host: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    // fetch refuses to set Host, so this request is built by hand.
    request(
      { port, path: "/mcp", method: "POST", headers: { host } },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    )
      .on("error", reject)
      .end("{}");
  });
}

describe("evening reminder, real program", () => {
  let folder: string;
  let program: Awaited<ReturnType<typeof startProgram>> | undefined;
  const start = async (now: string) => {
    program = await startProgram({ folder, now });
    return program;
  };

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "journal-inbox-e2e-"));
  });
  afterEach(async () => {
    await program?.stop();
    await rm(folder, { recursive: true, force: true });
  });

  it("6: answers an empty list once the owner saves", async () => {
    const running = await start("2026-09-22T21:00:00+08:00");
    expect(await running.reminderDue()).toEqual(
      text('["2026-09-22 set_time"]'),
    );

    await writeFile(
      path.join(folder, "last-save.json"),
      '{"savedAt":"2026-09-22T21:05:00+08:00"}',
    );

    // A top-level list: Infinitary would read {"due":[]} as a new line.
    expect(await running.reminderDue()).toEqual(text("[]"));
  });

  it("7: gives the same answer after a restart", async () => {
    const before = await start("2026-09-22T19:30:00+08:00");
    await before.unlock();
    const answer = await before.reminderDue();
    expect(answer).toEqual(text('["2026-09-22 mac_unlocked"]'));
    await before.stop();

    const after = await start("2026-09-22T21:30:00+08:00");

    expect(await after.reminderDue()).toEqual(answer);
  });

  it("10: offers one read-only tool that answers a date and a moment", async () => {
    const running = await start("2026-09-22T19:30:00+08:00");
    await running.unlock();

    const { tools } = await running.client.listTools();

    expect(tools.map((tool) => [tool.name, tool.annotations])).toEqual([
      ["reminder_due", { readOnlyHint: true }],
    ]);
    expect(await running.reminderDue()).toEqual(
      text('["2026-09-22 mac_unlocked"]'),
    );
  });

  it("11: refuses a request that names another host", async () => {
    const running = await start("2026-09-22T21:00:00+08:00");

    expect(await statusFor(running.mcpPort, "evil.example")).toBe(403);
  });

  // tailscale serve forwards the event port to every device on the tailnet.
  it("keeps the tool off the event port", async () => {
    const running = await start("2026-09-22T21:00:00+08:00");

    const response = await fetch(`${running.api}/mcp`, { method: "POST" });

    expect(response.status).toBe(404);
  });
});
