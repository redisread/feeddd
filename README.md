# feeddd

A calm, fast, local-first RSS reader built with **NSH `0.12.0`** for iOS, Android, macOS desktop, and Web.

## Structure

- `App.tsx` — Root NSH entry point
- `src/core/` — Domain types, engine/store contracts, defaults, and (in PR #2) RSS/Atom/JSON Feed parser, full-text extractor, OPML, rules, and persistent store
- `src/ui/` — Adaptive desktop/tablet/mobile NSH UI and editorial reader (PR #3)
- `.github/workflows/ci.yml` — Fast CI (`nsh check`, core unit tests, `nsh test`, `nsh build`)

## Development

Requires **NSH `0.12.0`** (pinned in `.nsh_version`) and Node 24 for core unit tests.

```sh
nsh check .
node --test src/core/*.test.mjs
nsh test .
nsh build .
nsh run .
```
