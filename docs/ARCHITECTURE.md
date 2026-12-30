# Architecture

How journal-inbox is built. The vocabulary is in [DOMAIN_LANGUAGE.md](DOMAIN_LANGUAGE.md).

## Layers

Four folders under `src/`. Arrows are imports, and they only point inward. `pnpm lint` fails when one points the other way, and `pnpm build` runs lint first, so the Docker build fails too. The rule is `noRestrictedImports` in the `overrides` of `biome.json`.

```mermaid
flowchart LR
  E[entrypoints<br/>api] --> I[infrastructure<br/>one adapter per port]
  E --> A[application<br/>use cases and ports]
  I --> A
  A --> D[domain<br/>types and pure functions]
```

| Layer | Holds | May import |
| --- | --- | --- |
| `src/domain` | Event as a plain type, and the day helpers `dayOf` and `wallClockOf`. | Nothing. No packages, no Node built-ins. |
| `src/application` | The use case for event intake and the port interfaces it depends on. | Domain. |
| `src/infrastructure` | One adapter per port, plus the env config loader. | Application and domain. |
| `src/entrypoints` | The Hono server. `main.ts` is the only file that knows which adapter fills which port. | Everything. |

## Use cases and ports

Ports are declared in `src/application/ports.ts`. Each has one adapter in infrastructure and one fake in `test/harness/fakes.ts`. The acceptance suite runs the use cases against those fakes alone, see [DEVELOPMENT.md](DEVELOPMENT.md).

| Port | What it does |
| --- | --- |
| Clock | Says what time it is. |
| EventLog | Appends events to the day's log and reads them back. |

The one use case is HandleEvent. It stamps an event from a device with the time it arrived and appends it to the log.

## One process

One container, one Node process. `main.ts` wires the adapters and starts the api.

```mermaid
flowchart TB
  subgraph container
    main[main.ts] --> api[api<br/>Hono on port PORT<br/>event intake, health]
  end
  devices[devices on the tailnet] -- POST event --> api
  api --> data[(/data volume)]
```

## Storage

Plain files in a Docker volume, no database.

```
/data
  2026-09-17/           one folder per Singapore day
    events.jsonl        append-only, one JSON object per line
```

Each line is one event: its name and the time it arrived. Nothing reads the log yet.

## Assumptions

Written down so we notice when one breaks.

- One user, ever. No auth beyond one shared secret on event intake.
- The day boundary is Singapore midnight, fixed at UTC+8.
- Events arrive at most a few per minute. No queue, no backpressure.
