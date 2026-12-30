# Deployment

## First time

Write `.env` from `.env.example` with real values. `EVENT_INTAKE_SECRET` is a long random string. The MacBook asks for the same value when its unlock watcher is installed.

`LAST_SAVE_DIR` is the folder on the server where the journal panel writes `last-save.json`. It must exist before the start, or Compose refuses to start. The container runs as user id 1000, which must be able to read the folder and the file. `LAST_SAVE_FILE` stays as in the example.

The server needs Docker and your user in the `docker` group. Clone this repo on it, write `.env`, then run the three commands under "Run it" in the [README](../README.md).

Tailscale then publishes the container on the tailnet as a Tailscale Service with HTTPS. The order matters:

1. In the admin console under Services, create a service named `journal-inbox` on `tcp:443`.
2. In the access controls, allow `tag:server` to host it and grant your devices access to `svc:journal-inbox`. Copy whatever another service of yours has.
3. On the server:
   ```sh
   tailscale serve --bg --service=svc:journal-inbox --https=443 http://127.0.0.1:8080
   ```
4. Back in the console, open the service and approve your server as its host. If the host is not listed, run `tailscale serve clear svc:journal-inbox` and repeat step 3, then reload the page.

The serve config lives in Tailscale, not in the repo, so a fresh server needs steps 3 and 4 again. Once approved:

```sh
curl https://journal-inbox.<tailnet>.ts.net/health
```

## Infinitary

Infinitary runs on the same server and asks the program there, so Tailscale does not publish the MCP port. Add an MCP server at `http://127.0.0.1:8081/mcp`, with the port from `MCP_PORT`. Then add a rule that watches the read-only tool `reminder_due` with no input, and tells only new lines. The owner turns the rule on in Settings. The first look only records where it starts.

## The MacBook

The MacBook tells the server when its screen unlocks. `devices/mac/unlock-watcher.swift` listens for the unlock and posts `mac_unlocked` to event intake. `devices/mac/install.sh` compiles it, writes a launchd agent that keeps it running, and loads the agent. It needs the Xcode command line tools for `swiftc`, and Tailscale connected.

```sh
JOURNAL_INBOX_URL='https://journal-inbox.<tailnet>.ts.net' devices/mac/install.sh     # asks for EVENT_INTAKE_SECRET from the server's .env
tail -f ~/Library/Logs/journal-inbox-unlock-watcher.log
```

Lock and unlock the screen. The log should say `mac_unlocked answered 202`. Run the script again after changing the secret. To remove the agent:

```sh
launchctl bootout gui/$(id -u)/com.journal-inbox.unlock-watcher
rm ~/Library/LaunchAgents/com.journal-inbox.unlock-watcher.plist
```

## Restarts

`restart: unless-stopped` brings the container back after a crash or a reboot. It does not restart after `docker compose stop` or `kill`, because Docker treats those as you asking for it to stay down. To test the policy without a reboot, kill the process from inside:

```sh
docker compose exec journal-inbox node -e 'process.kill(1, "SIGTERM")'
docker compose ps    # back to Up within seconds
```

The reboot case also needs the Docker daemon to start at boot:

```sh
sudo systemctl enable docker
```

## Updating

There is no pipeline. Deploys are a pull and a rebuild on the server, run from the clone of this repo:

```sh
ssh <user>@<server>
cd <clone of this repo>
git pull
docker compose up -d --build
docker compose ps                       # Up (healthy) within a minute
curl https://journal-inbox.<tailnet>.ts.net/health
docker compose logs -f                  # watch the first minute
```

`up -d --build` rebuilds the image and swaps the container only if the image changed. The `data` volume survives the swap. The Tailscale Service points at the host port, not the container, so nothing there changes.

If `.env` gained a value, add it before `up`. Without `LAST_SAVE_DIR`, Compose stops and names it. Without any other value, the process refuses to start and the container restarts in a loop, and `docker compose logs` names the missing value.

Old images pile up. `docker image prune -f` now and then.

### Rolling back

Check out the last good commit and rebuild:

```sh
git log --oneline -5
git checkout <sha>
docker compose up -d --build
```

Return to the branch with `git checkout main` when the fix is in. A rollback leaves the volume alone, so if the bad commit changed the storage layout, the old code now reads files in the new shape. Check what it wrote before rolling back across one of those.
