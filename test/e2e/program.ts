// Starts the real program as its own process, on a temporary folder and two free
// ports, and asks it the way Infinitary does.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import path from "node:path";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

const root = path.join(import.meta.dirname, "../..");

async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as { port: number };
  server.close();
  return port;
}

export async function startProgram(input: { folder: string; now: string }) {
  const port = await freePort();
  const mcpPort = await freePort();
  const child = spawn(
    process.execPath,
    ["--import", "./test/e2e/clock.mjs", "src/entrypoints/main.ts"],
    {
      cwd: root,
      env: {
        E2E_NOW: input.now,
        PORT: String(port),
        MCP_PORT: String(mcpPort),
        DATA_DIR: path.join(input.folder, "data"),
        EVENT_INTAKE_SECRET: "e2e-secret",
        REMIND_FROM: "19:00",
        REMIND_AT: "21:00",
        WROTE_SINCE: "17:00",
        LAST_SAVE_FILE: path.join(input.folder, "last-save.json"),
      },
    },
  );

  let output = "";
  await new Promise<void>((resolve, reject) => {
    const read = (chunk: Buffer) => {
      output += chunk;
      if (/api listening/.test(output) && /mcp listening/.test(output)) {
        resolve();
      }
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("exit", () =>
      reject(new Error(`the program stopped:\n${output}`)),
    );
  });

  const api = `http://127.0.0.1:${port}`;
  const client = new Client(
    { name: "infinitary", version: "e2e" },
    { versionNegotiation: { mode: "auto" } },
  );
  const url = new URL(`http://127.0.0.1:${mcpPort}/mcp`);
  await client
    .connect(new StreamableHTTPClientTransport(url))
    .catch((error: unknown) => {
      child.kill("SIGKILL");
      throw error;
    });

  return {
    api,
    mcpPort,
    client,
    async unlock() {
      const response = await fetch(`${api}/events`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-event-secret": "e2e-secret",
        },
        body: JSON.stringify({ name: "mac_unlocked" }),
      });
      if (response.status !== 202) throw new Error(`event ${response.status}`);
    },
    async reminderDue() {
      const result = await client.callTool({ name: "reminder_due" });
      return result.content;
    },
    async stop() {
      await client.close();
      if (child.exitCode !== null) return;
      child.kill("SIGTERM");
      await once(child, "exit");
    },
  };
}
