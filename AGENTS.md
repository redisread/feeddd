# feeddd Collaboration Rules

## Architecture & Boundaries

- **feeddd** is a local-first, cross-platform RSS reader built on **NSH `0.12.0`** targeting iOS, Android, macOS desktop (AppKit), and Web.
- Core domain types, engine contracts, parsing, extraction, OPML, rules, and storage live in `src/core/`.
- UI components and platform shells live in `src/ui/` and consume typed interfaces from `src/core/index.ts`.
- Keep RSS/XML/HTML parsing and raw HTTP fetching out of UI components.
- Never commit secrets, personal OPML exports, or temporary screenshots.

## Verification

Non-deploy PR/push CI (`.github/workflows/ci.yml`) has been removed to keep feedback fast and avoid redundant CI runs.

Before opening or updating a PR, run the full local verification script and include its summary in the PR description:

```sh
./scripts/verify.sh
```

The script runs `nsh check .`, `node --test src/core/*.test.mjs`, `nsh test .`, `nsh build .`, and reports `git status --short` (`.nsh/` is gitignored).

All code changes still go through Stamp PRs with independent code review. Ongoing repository health is monitored by the scheduled daily workflow `.github/workflows/nightly.yml` (02:00 Asia/Shanghai), which runs `./scripts/verify.sh` and tracks failures in a single GitHub Issue.
