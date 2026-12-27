# Architecture

How journal-inbox is built. The vocabulary is in [DOMAIN_LANGUAGE.md](DOMAIN_LANGUAGE.md).

## Layers

Four folders under `src/`. Arrows are imports, and they only point inward. `pnpm lint` fails when one points the other way, and `pnpm build` runs lint first, so the Docker build fails too. The rule is `noRestrictedImports` in the `overrides` of `biome.json`.

```mermaid
flowchart LR
  E[entrypoints<br/>api, worker, cli] --> I[infrastructure<br/>one adapter per port]
  E --> A[application<br/>use cases and ports]
  I --> A
  A --> D[domain<br/>types and pure functions]
```

| Layer | Holds | May import |
| --- | --- | --- |
| `src/domain` | Entry, Thought, Slot, Rule, Prompt, Day, Pause, Correction and the sort record as plain types, plus pure functions such as "given this event, this day and this time, which slot fires". The prompt table is `SLOTS` in `slot.ts` and `RULES` in `rule.ts`. Day state is a fold over the day's events and is never stored separately. | Nothing. No packages, no Node built-ins. |
| `src/application` | The use cases and the port interfaces they depend on. | Domain. |
| `src/infrastructure` | One adapter per port, plus the env config loader. | Application and domain. |
| `src/entrypoints` | The Hono server, the worker loop and the sort cli. `main.ts` and `cli/sort.ts` are the only files that know which adapter fills which port. | Everything. |

## Use cases and ports

Use cases live in application and reach the outside world only through ports. Each port has one adapter in infrastructure, and one fake in `test/harness/fakes.ts`. The acceptance suite runs the use cases against those fakes alone, see [DEVELOPMENT.md](DEVELOPMENT.md). Solid arrows are what a use case depends on. Dotted lines pair a port with its adapter. RecordEntry, HandleEvent, SendPrompt, SortDay and SendReport exist. Transcriber has no use case yet.

```mermaid
flowchart LR
  subgraph application
    RE[RecordEntry]
    HE[HandleEvent]
    SP[SendPrompt]
    SD[SortDay]
    SR[SendReport]
  end
  subgraph ports
    Clock
    MessageSender
    Transcriber
    EntryStore
    EventLog
    ThoughtSplitter
    VaultWriter
    LinearWriter
    JournalWriter
    SortRecordStore
  end
  subgraph infrastructure
    SystemClock
    grammY
    Groq
    FS[filesystem store]
    Claude[Claude Code headless]
    Vault[vault repo]
    Linear[Linear SDK]
    Journal[journal repo]
    FS2[filesystem sort record]
  end
  RE --> EntryStore & EventLog & Clock
  HE --> EventLog & Clock
  SP --> MessageSender & EventLog & Clock
  SD --> EntryStore & EventLog & ThoughtSplitter & VaultWriter & LinearWriter & JournalWriter & SortRecordStore
  SR --> MessageSender & SortRecordStore
  Clock -.- SystemClock
  MessageSender -.- grammY
  Transcriber -.- Groq
  EntryStore -.- FS
  EventLog -.- FS
  ThoughtSplitter -.- Claude
  VaultWriter -.- Vault
  LinearWriter -.- Linear
  JournalWriter -.- Journal
  SortRecordStore -.- FS2
```

All ten ports are in `src/application/ports.ts`.

Telegram is also the way in. `src/infrastructure/telegram/telegram-listener.ts` is not behind a port: it listens for messages with grammY and calls RecordEntry, and the worker starts and stops it. Ports are for what use cases call. The listener calls a use case, like the api does for events.

| Port | What it does |
| --- | --- |
| Clock | Says what time it is. |
| MessageSender | Sends and deletes Telegram messages. |
| Transcriber | Turns an OGG file into a transcript. |
| EntryStore | Appends entries to the raw daily file and reads it back. |
| EventLog | Appends events to the day's log and reads them back. |
| ThoughtSplitter | Splits a raw daily file into thoughts, each with a destination. |
| VaultWriter | Writes a thought to the vault repo, and takes it back for a correction. |
| LinearWriter | Writes a thought to Linear as an issue or a comment, takes it back, and lists open issues. |
| JournalWriter | Writes a thought to the journal repo, and takes it back. |
| SortRecordStore | Reads and writes the sort record in the day folder. |

## The sort run

SortDay runs for one day. It reads the raw daily file and pulls out the corrections, which are entries like `LIFE-52 should be vault`. Each correction moves a thought in the most recent sort record that holds it, up to a week back. The writer that holds it takes it back and the new one writes it to that same day. The rest of the entries go to the ThoughtSplitter in one call, along with the office day from the events log and Linear's open issues. Each thought then goes to its writer. A comment on an issue that is not open becomes a new issue instead. The run rewrites `sort.json` after every thought, and a day that already has one is left alone, so a run that dies halfway never writes a thought twice when run again. If the splitter fails, every entry goes to Linear as an Unsorted issue, since the run could not place any of them.

The splitter adapter runs `claude -p` inside the vault folder with only the Read, Glob and Grep tools, so it can read the role and project notes when it picks a wikilink. `--json-schema` pins the output to the zod schema in `claude-code-splitter.ts`. The prompt is in `splitter-prompt.ts`, tuned against the eval set.

| Destination | Where a thought lands |
| --- | --- |
| Vault | A `- HH:MM` bullet in the vault's `journal/<day>.md`, with `→ [[note]]` when the splitter guessed a role or project note. It goes above `## Folded` and sets `folded: false`. Left uncommitted. |
| Linear | A new issue with the thought as its body, Personal Life or Engineering. A comment instead when it matches an open issue. A Personal Life issue labelled Unsorted when the splitter could not place it. |
| Journal | A `## HH:MM` block in the journal repo's `<day>.md`. Left uncommitted. |

SendReport sends one line built from the day's `sort.json`, like `sorted: 3 to vault, 1 Linear issue LIFE-52, 2 personal; moved LIFE-40 to vault`. For the first two weeks `pnpm sort <day>` runs both by hand. The worker schedules them only once the eval set says the splitter is right often enough.

## One process, three entrypoints

One container, one Node process. `main.ts` wires the adapters and starts the api and the worker. The cli is the same code, run by hand for one day.

```mermaid
flowchart TB
  subgraph container
    direction TB
    main[main.ts]
    main --> api[api<br/>Hono on 127.0.0.1:8080<br/>event intake, health]
    main --> worker[worker<br/>grammY polling, clock-driven slots,<br/>before-bed recheck, nightly sort]
    cli[cli<br/>pnpm sort day]
  end
  devices[devices on the tailnet] -- POST event --> api
  telegram[Telegram] <-- long polling --> worker
  worker --> data[(/data volume)]
  api --> data
  cli --> data
  worker --> vault[/vault repo/]
  worker --> journal[/journal repo/]
  worker --> linear[Linear]
```

## A day, end to end

```mermaid
sequenceDiagram
  participant Dev as device
  participant Bot as journal-inbox
  participant TG as Telegram
  participant Sort as sort run
  Dev->>Bot: event mac_unlocked
  Bot->>Bot: rules: which slot fires?
  Bot->>TG: prompt for after_shower
  TG->>Bot: entry (text, audio or link)
  Bot->>Bot: append to raw daily file
  Note over Bot: repeat all day
  Sort->>Bot: nightly, read raw daily file
  Sort->>Sort: split into thoughts
  Sort->>Sort: each thought to vault, Linear or journal
  Sort->>TG: morning report
  TG->>Bot: correction reply
  Bot->>Bot: move the thought
```

## Stack

Node 24, TypeScript strict, ESM, pnpm. Node runs the `.ts` files directly in dev, and `tsc` compiles them for production. TypeScript is on 7, the Go compiler.

- grammY with the files plugin for Telegram
- Hono with its Node adapter and zod validator for event intake
- zod at every boundary: event payloads, config, splitter output
- Vitest
- Linear SDK
- Groq over plain fetch
- Claude Code headless mode for the splitter, version pinned by `CLAUDE_CODE_VERSION` in the Dockerfile
- Biome for lint and format. It has its own parser, so it never blocks a TypeScript upgrade.

A package joins `package.json` in the ticket that first uses it.

## Storage

Plain files in a Docker volume, no database.

```
/data
  pause.json            outlives a day, so it sits outside the day folders
  2026-09-17/           one folder per Singapore day
    entries.md          the raw daily file
    events.jsonl        append-only, one JSON object per line
    audio/              OGG files
    sort.json           the sort record, one line per thought with where it landed
```

`entries.md` is the permanent record and is only ever appended to. Each entry is a heading with the Singapore wall-clock time it arrived and, once prompts land, the slot it answers, then the message.

```
## 09:20

standup went long again

## 21:05 · after_shower

Never Gonna Give You Up
https://youtu.be/dQw4w9WgXcQ
```

The bot logs its own actions, such as entry recorded, prompt sent and prompt deleted, as events too. A restart loses nothing because day state is rebuilt from the log. `dayStateFrom` in `day.ts` replays the log and gives the slots that already fired today and the prompt still open. A prompt stays open until the next entry, which answers it and carries its slot, or until the next prompt, which deletes it from the chat first. SQLite is the upgrade path if cross-day queries get painful, and only infrastructure would change.

## Assumptions

Written down so we notice when one breaks.

- One user, ever. No auth beyond the owner's Telegram id and one shared secret on event intake.
- Singapore time is the day boundary, even in Malaysia.
- The server is up whenever a prompt should fire. If it is down, prompts are lost, not queued.
- Events arrive at most a few per minute. No queue, no backpressure.
- The vault README conventions stay as they are today.
- Groq's free tier stays free, and a voice note never exceeds Telegram's 20 MB download cap.
- The LLM decides routing. We correct it, we don't hand-write routing rules.
- A logged-in Claude Code CLI on the server is an acceptable way to run the splitter on the existing subscription.
