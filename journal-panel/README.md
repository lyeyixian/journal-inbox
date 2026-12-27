# Journal panel

A copy of the finished Infinitary panel for writing journal entries. It is separate from the Telegram bot: it is left out of the bot's image and checks, and nothing runs from this copy. The running panel lives in the Infinitary Personal workspace, in `journal/`. Entries are not in this repository.

This repository is public, so two files differ from the running panel. `server.ts` names a placeholder data folder, and `manifest.json` has no `origin`.

## Copy the next finished version

Only committed files are copied. From the root of this repository, on the home server:

```sh
panel=/path/to/personal-workspace   # set this
git -C "$panel" log -1 --format=%H -- journal   # name this commit in the pull request
git rm -rq journal-panel ':!journal-panel/README.md'
git -C "$panel" archive HEAD:journal | tar -x -C journal-panel
git add journal-panel
git diff --cached journal-panel/server.ts journal-panel/manifest.json   # reapply real changes by hand
git checkout HEAD -- journal-panel/server.ts journal-panel/manifest.json
git status
node --test journal-panel/tests/*.test.ts
```

Before committing, read the whole change. It must hold no database file, entry, secret, name, address or private folder path. Then open a pull request.
