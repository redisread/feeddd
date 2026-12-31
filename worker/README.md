# `worker/`

Optional lightweight Cloudflare Worker providing an SSRF-safe `/api/fetch?url=...` CORS proxy for **feeddd** Web builds.

- Native iOS, Android, and macOS desktop builds fetch RSS/Atom/JSON Feeds and article pages directly.
- Web builds can configure `ReaderPrefs.webProxyUrl` to point at `/api/fetch`.
- Blocks non-HTTP(S) schemes, credentials in URLs, `localhost`, `.local`, `.internal`, cloud metadata hosts, RFC1918/loopback/link-local IPv4 ranges, and IPv6 ULA/loopback/link-local addresses. Validates every redirect hop (max 3), enforces a 10s timeout, and caps response bodies at 2 MB.
