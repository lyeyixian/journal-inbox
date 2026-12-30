# Architecture

How journal-inbox is built. The vocabulary is in [DOMAIN_LANGUAGE.md](DOMAIN_LANGUAGE.md).

## Layers

Four folders under `src/`. Arrows are imports, and they only point inward. `pnpm lint` fails when one points the other way, and `pnpm build` runs lint first, so the Docker build fails too. The rule is `noRestrictedImports` in the `overrides` of `biome.json`.

```mermaid
flowchart LR
  E[entrypoints<br/>api, mcp] --> I[infrastructure<br/>one adapter per port]
  E --> A[application<br/>use cases and ports]
  I --> A
  A --> D[domain<br/>types and pure functions]
```

| Layer | Holds | May import |
| --- | --- | --- |
| `src/domain` | Event as a plain type, the day helpers `dayOf` and `wallClockOf`, and `dueReminder`, the one function that says what reminder is due. | Nothing. No packages, no Node built-ins. |
| `src/application` | The use cases and the port interfaces they depend on. | Domain. |
| `src/infrastructure` | One adapter per port, plus the env config loader. | Application and domain. |
| `src/entrypoints` | The two Hono apps, for event intake and for MCP. `main.ts` is the only file that knows which adapter fills which port. | Everything. |

## Use cases and ports

Ports are declared in `src/application/ports.ts`. Each has one adapter in infrastructure and one fake in `test/harness/fakes.ts`. The acceptance suite runs the use cases against those fakes alone, see [DEVELOPMENT.md](DEVELOPMENT.md).

| Port | What it does |
| --- | --- |
| Clock | Says what time it is. |
| EventLog | Appends events to the day's log and reads them back. |
| LastSave | Says when the owner last saved in the journal panel. |

HandleEvent stamps an event from a device with the time it arrived and appends it to the log. ReminderDue reads the clock, the day's events and the last save, and hands them to `dueReminder`.

## The reminder

[ADR-0001](adr/0001-infinitary-shows-the-reminders.md) holds why Infinitary shows the reminder and this program only decides when. The times are settings, listed in `.env.example`. `dueReminder` answers with a list:

| The day so far | Answer |
| --- | --- |
| Saved today at or after `WROTE_SINCE` | `[]` |
| Else, a Mac unlock today from `REMIND_FROM` up to `REMIND_AT` | `["2026-09-22 mac_unlocked"]` |
| Else, the clock is at or after `REMIND_AT` | `["2026-09-22 set_time"]` |
| Else | `[]` |

The program saves nothing about a sent reminder. It works the answer out again on each question, so a restart changes nothing, and midnight starts a new day. The answer stays the same for the rest of the day until a save clears it. Infinitary shows a card when a new line appears in the list.

The MCP tool `reminder_due` takes no input, is read-only, and returns the list as JSON text. The list is the whole answer, never an object around it: Infinitary would read `{"due":[]}` as a new line and show a card when a reminder clears.

The journal panel replaces a small file after each save, `{"savedAt":"2026-09-22T21:14:05+08:00"}`. A file that is missing or cannot be read counts as no save, and the log says why once.

## One process

One container, one Node process. `main.ts` wires the adapters and starts two servers on two ports. The api port is the one Tailscale publishes. The MCP port answers only on the server itself, and refuses a request whose `Host` header is not a loopback name.

```mermaid
flowchart TB
  subgraph container
    main[main.ts] --> api[api<br/>Hono on port PORT<br/>event intake, health]
    main --> mcp[mcp<br/>Hono on port MCP_PORT<br/>reminder_due]
  end
  devices[devices on the tailnet] -- POST event --> api
  infinitary[Infinitary on the server] -- asks about once a minute --> mcp
  panel[journal panel] -- time of each save --> lastsave[(/last-save, read-only)]
  api --> data[(/data volume)]
  mcp --> data
  mcp --> lastsave
```

## Storage

Plain files in a Docker volume, no database.

```
/data
  2026-09-17/           one folder per Singapore day
    events.jsonl        append-only, one JSON object per line
```

Each line is one event: its name and the time it arrived. ReminderDue reads the current day's log for unlocks.

`/last-save` is a folder of the server, mounted read-only, where the journal panel keeps `last-save.json`. The whole folder is mounted because the panel replaces the file.

## Assumptions

Written down so we notice when one breaks.

- One user, ever. No auth beyond one shared secret on event intake.
- The day boundary is Singapore midnight, fixed at UTC+8.
- Events arrive at most a few per minute. No queue, no backpressure.
- Infinitary and this program run on the same server, so the MCP port needs no password. Any program on the server can see that a reminder is due.
- A reminder comes only while Infinitary runs.
