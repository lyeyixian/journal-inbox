# Development

Needs Node 24 and Docker. Node 24 ships corepack, which runs the pnpm version that `package.json` pins. Run `corepack enable` once. Never install packages with npm.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm check
```

The scripts are in `package.json`. `pnpm check` runs format, lint, typecheck and tests. Run it before every commit.

GitHub runs `pnpm check` and `node --test journal-panel/tests/*.test.ts` on every pull request, from `.github/workflows/check.yml`. A ruleset blocks a merge into `main` until that `check` job passes.

## Tests

`pnpm test` is the trusted suite. It runs in under ten seconds, and the script kills it if it does not. It never opens a socket and never reads the real clock, and the only files it touches are in a temp folder that the file adapters' unit tests make and remove.

| Command | What runs | When |
| --- | --- | --- |
| `pnpm test` | Acceptance scenarios in `test/acceptance` and unit tests next to the code in `src` | Every commit |
| `pnpm test:smoke` | `test/smoke/smoke.sh`: builds the image, starts it with Compose, checks health, posts an event, finds it in the log | Before a deploy, or when the Dockerfile or Compose file changes |
| `node --test journal-panel/tests/*.test.ts` | Tests of the copy of the journal panel | Every pull request, from CI |

### Writing a scenario

Each scenario reads as given, when, then, and runs a use case against fakes for every port. `test/harness/fakes.ts` holds one fake per port in `src/application/ports.ts` plus `FakeClock`, and `test/harness/world.ts` wires them into every use case:

```ts
const world = createWorld();

world.clock.set("2026-09-22 21:00"); // Singapore wall clock
await world.handleEvent("mac_unlocked");

expect(world.eventLog.events).toEqual([
  { name: "mac_unlocked", at: singapore("2026-09-22 21:00") },
]);
```

If a scenario seems to need a new fake or new setup, the world is missing something every scenario should have, so add it there.

`test/harness/no-network.ts` loads before every acceptance test and makes `fetch` and socket connects throw. A real adapter reaching into the suite fails loudly instead of quietly hitting the network.
