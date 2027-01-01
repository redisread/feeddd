# feeddd

A calm, fast, local-first RSS reader built with **NSH `0.12.0`** for iOS, Android, macOS desktop, and Web.

## Documentation

- [Architecture](docs/architecture.md) — runtime layers, data flows, persistence, security boundaries, and cross-platform capabilities.
- [Tech stack & toolchain](docs/tech-stack.md) — frontend/client, Worker deployment, CI, local commands, and configuration reference.

## Highlights

- **Dual reading modes**: Switch seamlessly between **Classic Inbox** (strict unread counts & batch mark-read) and **Calm River** (scroll-through reading without badge anxiety).
- **Editorial reader**: Four themes (`Paper`, `Sepia`, `Ink`, `OLED`), adjustable font family/size/line height/width, reading progress & estimated duration, one-tap full-text extraction, and inline paragraph highlights with notes.
- **Zero-friction cold start**: Ships with a verified 15-feed **Starter Pack** (AI & ML, Engineering, Design & Web, 中文精选) plus blog URL auto-discovery and OPML 2.0 import/export.
- **Explainable noise filtering**: Keyword and regex rules for mute, highlight, and auto-star.
- **Local-first & cross-platform**: Zero-dependency RSS 2.0/Atom 1.0/JSON Feed 1.1 engine running identically on iOS, Android, macOS AppKit, and Web. Native hosts fetch feeds directly; Web uses an optional SSRF-safe Cloudflare Worker proxy (`/api/fetch`).

## Structure

- `App.tsx` — Root NSH entry point
- `src/core/` — Domain types, contracts, RSS/Atom/JSON Feed parser, HTML→`ReaderBlock[]` extractor, OPML 2.0, rules engine, Starter Pack, and persistent `FeedddStore`
- `src/ui/` — Adaptive desktop/tablet/mobile NSH UI and editorial reader
- `worker/` — Optional Cloudflare Worker serving Web static assets + SSRF-safe `/api/fetch` CORS proxy
- `wrangler.jsonc` — Cloudflare Worker deployment configuration for Web builds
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

## Packaging & Deployment

```sh
# Web static bundle + Cloudflare Worker deploy (same-origin /api/fetch proxy)
nsh package . --target web --out .nsh/out/web
wrangler deploy

# macOS desktop app
nsh package . --target macos --out dist/macos

# iOS & Android packages
nsh package . --target ios --out dist/ios
nsh package . --target android --out dist/android
```

## Keyboard Shortcuts (Desktop)

- `j` / `k` — Next / previous article
- `m` — Toggle read / unread
- `s` — Toggle star
- `l` — Toggle read later
- `f` — Fetch full text
- `v` — Open original URL
- `r` — Refresh feeds
- `Shift+A` — Mark all read
- `/` — Search
- `?` — Show shortcut sheet
