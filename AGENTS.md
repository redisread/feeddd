# feeddd Collaboration Rules

## Architecture & Boundaries

- **feeddd** is a local-first, cross-platform RSS reader built on **NSH `0.12.0`** targeting iOS, Android, macOS desktop (AppKit), and Web.
- Core domain types, engine contracts, parsing, extraction, OPML, rules, and storage live in `src/core/`.
- UI components and platform shells live in `src/ui/` and consume typed interfaces from `src/core/index.ts`.
- Keep RSS/XML/HTML parsing and raw HTTP fetching out of UI components.
- Never commit secrets, personal OPML exports, or temporary screenshots.

## Verification

Before opening or merging a PR, run:

```sh
nsh check .
node --test src/core/*.test.mjs
nsh test .
nsh build .
```

All code changes go through Stamp PRs with independent review and green CI (`quality`).
