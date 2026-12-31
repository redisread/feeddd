# `src/ui/`

UI layer for **feeddd** across desktop (macOS AppKit / wide Web), tablet, and mobile (iOS / Android).

- Keep UI components consuming contracts and state from `../core/index.ts`.
- Avoid putting RSS/XML parsing, OPML logic, or raw HTTP fetching directly inside UI components.
