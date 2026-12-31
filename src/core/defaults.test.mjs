import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_READER_PREFS,
  READER_THEMES,
  STORE_SCHEMA_VERSION,
  createEmptySnapshot,
} from "./defaults.ts";
import { STARTER_FEEDS } from "./starter-feeds.ts";

test("reader themes define all four palettes", () => {
  assert.deepEqual(Object.keys(READER_THEMES).sort(), ["ink", "oled", "paper", "sepia"]);
  for (const theme of Object.values(READER_THEMES)) {
    assert.match(theme.background, /^#[0-9A-F]{6}$/i);
    assert.match(theme.foreground, /^#[0-9A-F]{6}$/i);
    assert.match(theme.accent, /^#[0-9A-F]{6}$/i);
  }
});

test("createEmptySnapshot returns isolated copies", () => {
  const first = createEmptySnapshot();
  const second = createEmptySnapshot();
  assert.equal(first.version, STORE_SCHEMA_VERSION);
  assert.equal(first.prefs.mode, DEFAULT_READER_PREFS.mode);
  assert.equal(first.prefs.theme, "paper");
  assert.equal(first.isRefreshing, false);
  first.feeds.push({
    id: "f1",
    url: "https://example.com/feed.xml",
    siteUrl: "https://example.com",
    title: "Example",
    folderId: null,
    format: "rss",
    health: "ok",
    errorCount: 0,
    createdAt: 0,
  });
  first.prefs.fontSize = 22;
  assert.equal(second.feeds.length, 0);
  assert.equal(second.prefs.fontSize, DEFAULT_READER_PREFS.fontSize);
});

test("STARTER_FEEDS contains 15 unique HTTPS verified feeds", () => {
  assert.equal(STARTER_FEEDS.length, 15);
  const seen = new Set();
  for (const feed of STARTER_FEEDS) {
    assert.ok(feed.title.trim().length > 0);
    assert.ok(feed.folderName.trim().length > 0);
    assert.equal(new URL(feed.url).protocol, "https:");
    assert.equal(new URL(feed.siteUrl).protocol, "https:");
    assert.ok(!seen.has(feed.url), `duplicate starter feed URL: ${feed.url}`);
    seen.add(feed.url);
  }
});
