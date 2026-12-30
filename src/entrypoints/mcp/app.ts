import { createMcpHonoApp } from "@modelcontextprotocol/hono";
import {
  createMcpHandler,
  localhostAllowedHostnames,
  McpServer,
} from "@modelcontextprotocol/server";
import type { Context, Hono } from "hono";

export function createMcpApp(deps: {
  reminderDue: () => Promise<string[]>;
}): Hono {
  const mcp = createMcpHandler(() => {
    const server = new McpServer({ name: "journal-inbox", version: "1.0.0" });
    server.registerTool(
      "reminder_due",
      {
        description: "The journal reminder that is due now, or an empty list.",
        annotations: { readOnlyHint: true },
      },
      async () => ({
        content: [
          { type: "text", text: JSON.stringify(await deps.reminderDue()) },
        ],
      }),
    );
    return server;
  });

  // The server listens on every interface inside the container, so the SDK
  // cannot guess which Host headers are safe. Without this list it checks none.
  const app = createMcpHonoApp({
    host: "0.0.0.0",
    allowedHosts: localhostAllowedHostnames(),
  });
  app.all("/mcp", (c: Context) =>
    mcp.fetch(c.req.raw, { parsedBody: c.get("parsedBody") }),
  );
  return app;
}
