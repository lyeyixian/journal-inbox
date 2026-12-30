# journal-inbox

A small service on the home server that logs events from the owner's devices, such as the MacBook unlocking, into one folder per day. One user, one container.

The journal itself lives in the journal panel inside Infinitary. This service does not read or store journal entries.

## Run it

Needs Docker. From a clone of the repo:

```sh
cp .env.example .env     # fill in every value
docker compose up -d --build
curl http://127.0.0.1:8080/health
```

Compose publishes the port on `127.0.0.1` only, so nothing on the LAN or the internet can reach it.

## Config

The process reads config from env through the zod schema in `src/infrastructure/config/env-config.ts`. It prints every missing value and exits with code 1 if any are absent. `.env.example` lists them all.

## More

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the home server, the Tailscale Service and the MacBook
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the commands and the test layers
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for layers, ports, storage and assumptions
- [docs/DOMAIN_LANGUAGE.md](docs/DOMAIN_LANGUAGE.md) for the words everything uses
- [docs/adr](docs/adr) for the decisions and why they were made
- [journal-panel/README.md](journal-panel/README.md) for the copy of the journal panel, which is not part of this service
