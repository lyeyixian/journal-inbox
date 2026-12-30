# Journal panel

A copy of the finished Infinitary panel for writing journal entries. It is separate from the event service in this repository: it is left out of that service's image and `pnpm check`, and nothing runs from this copy. GitHub runs its tests on every pull request. The running panel lives in the Infinitary Personal workspace, in `journal/`. Entries are not in this repository.

This repository is public, so two files differ from the running panel. `server.ts` names a placeholder data folder, and `manifest.json` has no `origin`.

## Copy the next finished version

Only committed files are copied. `server.ts` and `manifest.json` are left as they are here, so the private versions never enter this repository. From the root of this repository, on the home server:

```sh
panel=/path/to/personal-workspace   # set this
git -C "$panel" log -1 --format=%H -- journal   # name this commit in the pull request
git rm -rq journal-panel ':!journal-panel/README.md' ':!journal-panel/server.ts' ':!journal-panel/manifest.json'
git -C "$panel" archive HEAD:journal | tar -x -C journal-panel --exclude=server.ts --exclude=manifest.json
git add journal-panel
# Compare the two files left out. Edit in real changes by hand, without private details, then git add them.
git -C "$panel" show HEAD:journal/server.ts | diff journal-panel/server.ts - || true
git -C "$panel" show HEAD:journal/manifest.json | diff journal-panel/manifest.json - || true
git status
node --test journal-panel/tests/*.test.ts
```

Before committing, read the whole change. It must hold no database file, entry, secret, name, address or private folder path. Then open a pull request.
