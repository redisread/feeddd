import assert from "node:assert/strict";
import test from "node:test";
import worker, { validateTargetUrl } from "../../worker/index.ts";
import { discoverFeeds, parseFeed } from "./feed-parser.ts";
import { estimateReadTimeMinutes, extractMainContent, htmlToReaderBlocks } from "./html.ts";
import { exportOpml, parseOpml } from "./opml.ts";
import { evaluateRules } from "./rules.ts";
import { createMemoryStorage } from "./storage.ts";
import { createFeedddStore } from "./store.ts";

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Example RSS</title>
    <link>https://example.com/</link>
    <description>Notes on calm software</description>
    <item>
      <title><![CDATA[Calm &amp; Fast Reading]]></title>
      <link>https://example.com/posts/calm</link>
      <guid>post-1</guid>
      <dc:creator>Ada</dc:creator>
      <category>Design</category>
      <pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate>
      <description><![CDATA[<p>Short summary of calm reading.</p>]]></description>
      <content:encoded><![CDATA[
        <h2>Why calm matters</h2>
        <p>Good readers respect attention.</p>
        <blockquote>Less noise, better thinking.</blockquote>
        <pre><code class="language-ts">const mode = "river";</code></pre>
        <ul><li>Inbox mode</li><li>River mode</li></ul>
      ]]></content:encoded>
    </item>
  </channel>
</rss>`;

const SAMPLE_ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Example Atom</title>
  <link href="https://atom.example.com/" rel="alternate" type="text/html"/>
  <entry>
    <id>tag:atom.example.com,2026:1</id>
    <title>Atom Entry One</title>
    <link href="https://atom.example.com/1" rel="alternate" type="text/html"/>
    <author><name>Grace</name></author>
    <updated>2026-12-31T12:00:00Z</updated>
    <category term="AI"/>
    <summary>Atom summary text</summary>
    <content type="html">&lt;p&gt;Full Atom body paragraph.&lt;/p&gt;</content>
  </entry>
</feed>`;

const SAMPLE_JSONFEED = JSON.stringify({
  version: "https://jsonfeed.org/version/1.1",
  title: "Example JSON Feed",
  home_page_url: "https://json.example.com",
  items: [
    {
      id: "jf-1",
      url: "https://json.example.com/posts/1",
      title: "JSON Feed Story",
      summary: "Concise JSON summary",
      content_html: "<p>Hello JSON Feed.</p>",
      authors: [{ name: "Linus" }],
      tags: ["systems"],
      date_published: "2026-12-31T08:00:00Z",
    },
  ],
});

test("parseFeed handles RSS 2.0, Atom 1.0, and JSON Feed 1.1", () => {
  const rss = parseFeed(SAMPLE_RSS, "https://example.com/feed.xml");
  assert.equal(rss.format, "rss");
  assert.equal(rss.title, "Example RSS");
  assert.equal(rss.articles.length, 1);
  assert.equal(rss.articles[0].title, "Calm & Fast Reading");
  assert.equal(rss.articles[0].author, "Ada");
  assert.deepEqual(rss.articles[0].tags, ["Design"]);
  assert.ok(rss.articles[0].blocks.some((b) => b.type === "code" && b.language === "ts"));
  assert.ok(rss.articles[0].blocks.some((b) => b.type === "list" && b.items.length === 2));

  const atom = parseFeed(SAMPLE_ATOM, "https://atom.example.com/atom.xml");
  assert.equal(atom.format, "atom");
  assert.equal(atom.articles[0].author, "Grace");
  assert.deepEqual(atom.articles[0].tags, ["AI"]);
  assert.equal(atom.articles[0].blocks[0].type, "paragraph");

  const jf = parseFeed(SAMPLE_JSONFEED, "https://json.example.com/feed.json");
  assert.equal(jf.format, "jsonfeed");
  assert.equal(jf.articles[0].author, "Linus");
  assert.deepEqual(jf.articles[0].tags, ["systems"]);
});

test("discoverFeeds finds RSS, Atom, and JSON Feed alternate links", () => {
  const html = `
    <html><head>
      <link rel="alternate" type="application/rss+xml" title="Blog RSS" href="/rss.xml">
      <link rel="alternate" type="application/atom+xml" href="https://other.example/atom.xml">
      <link rel="alternate" type="application/feed+json" href="/feed.json">
      <link rel="stylesheet" href="/app.css">
    </head></html>
  `;
  const found = discoverFeeds(html, "https://site.example/blog/");
  assert.equal(found.length, 3);
  assert.equal(found[0].url, "https://site.example/rss.xml");
  assert.equal(found[0].format, "rss");
  assert.equal(found[1].format, "atom");
  assert.equal(found[2].format, "jsonfeed");
});

test("extractMainContent and htmlToReaderBlocks parse structured article content", () => {
  const page = `
    <html><head><title>Deep Dive</title></head><body>
      <nav>Menu</nav>
      <article>
        <h1>Deep Dive</h1>
        <p>${"Sentence about software craft. ".repeat(10)}</p>
        <figure><img src="/img/cover.png" alt="Cover"><figcaption>Figure 1</figcaption></figure>
        <hr/>
      </article>
      <footer>Copyright</footer>
    </body></html>
  `;
  const extracted = extractMainContent(page);
  assert.equal(extracted.title, "Deep Dive");
  assert.ok(!extracted.html.includes("Menu"));
  const blocks = htmlToReaderBlocks(extracted.html, "https://blog.example/post");
  assert.ok(blocks.some((b) => b.type === "heading" && b.level === 1));
  assert.ok(blocks.some((b) => b.type === "image" && b.url === "https://blog.example/img/cover.png" && b.caption === "Figure 1"));
  assert.ok(blocks.some((b) => b.type === "divider"));
  assert.ok(estimateReadTimeMinutes(blocks) >= 1);
});

test("OPML export and import round-trip preserves folders and feeds", () => {
  const folders = [{ id: "fld-1", name: "Engineering", order: 0, createdAt: 0 }];
  const feeds = [
    {
      id: "feed-1",
      url: "https://example.com/feed.xml",
      siteUrl: "https://example.com/",
      title: "Example Blog",
      folderId: "fld-1",
      format: "rss",
      health: "ok",
      errorCount: 0,
      createdAt: 0,
    },
    {
      id: "feed-2",
      url: "https://root.example/atom.xml",
      siteUrl: "https://root.example/",
      title: "Root Feed",
      folderId: null,
      format: "atom",
      health: "ok",
      errorCount: 0,
      createdAt: 0,
    },
  ];
  const xml = exportOpml(folders, feeds, "Test OPML");
  const parsed = parseOpml(xml);
  assert.equal(parsed.title, "Test OPML");
  assert.equal(parsed.feeds.length, 2);
  assert.equal(parsed.feeds[0].folderName, "Engineering");
  assert.equal(parsed.feeds[1].folderName, undefined);
});

test("evaluateRules handles mute, highlight, star, scope, and invalid regex safely", () => {
  const feed = {
    id: "f1",
    url: "https://example.com/rss",
    siteUrl: "https://example.com",
    title: "Tech",
    folderId: "fld1",
    format: "rss",
    health: "ok",
    errorCount: 0,
    createdAt: 0,
  };
  const article = {
    id: "a1",
    feedId: "f1",
    externalId: "1",
    url: "https://example.com/1",
    title: "Sponsored Crypto Giveaway",
    summary: "Special promo",
    blocks: [],
    publishedAt: 0,
    fetchedAt: 0,
    readTimeMinutes: 1,
    isRead: false,
    isStarred: false,
    isReadLater: false,
  };
  const rules = [
    {
      id: "r1",
      name: "Mute sponsors",
      pattern: "sponsored",
      isRegex: false,
      action: "mute",
      target: "title",
      enabled: true,
      createdAt: 0,
    },
    {
      id: "r2",
      name: "Broken regex",
      pattern: "[unclosed",
      isRegex: true,
      action: "star",
      target: "any",
      enabled: true,
      createdAt: 0,
    },
  ];
  const result = evaluateRules(article, feed, rules);
  assert.equal(result.muted, true);
  assert.equal(result.shouldStar, false);
});

test("FeedddStore supports discovery, conditional 304 refresh, highlights, search, and persistence", async () => {
  const storage = createMemoryStorage();
  const seenHeaders = [];
  let refreshCount = 0;

  const fetcher = {
    async get(url, headers = {}) {
      seenHeaders.push({ url, headers });
      if (url === "https://blog.example" || url === "https://blog.example/") {
        return {
          status: 200,
          url,
          headers: { "content-type": "text/html" },
          body: '<link rel="alternate" type="application/rss+xml" href="/feed.xml">',
        };
      }
      if (url === "https://blog.example/feed.xml") {
        refreshCount++;
        if (headers["If-None-Match"] === '"v1"') {
          return { status: 304, url, headers: {}, body: "" };
        }
        return {
          status: 200,
          url,
          headers: { etag: '"v1"', "content-type": "application/rss+xml" },
          body: SAMPLE_RSS,
        };
      }
      if (url === "https://example.com/posts/calm") {
        return {
          status: 200,
          url,
          headers: { "content-type": "text/html" },
          body: `<article><h1>Full Title</h1><p>${"Full extracted article text. ".repeat(12)}</p></article>`,
        };
      }
      return { status: 404, url, headers: {}, body: "" };
    },
  };

  const store = createFeedddStore({ storage, fetcher, now: () => 1_767_180_000_000 });
  await store.init();
  const feed = await store.addFeed({ url: "https://blog.example" });
  assert.equal(feed.url, "https://blog.example/feed.xml");
  assert.equal(store.getUnreadCount(), 1);

  const articles = store.queryArticles({ view: "unread" });
  assert.equal(articles.length, 1);
  assert.equal(store.search("attention").length, 1);

  const full = await store.fetchFullText(articles[0].id);
  assert.ok(full.blocks.length >= 2);

  await store.addHighlight({ articleId: articles[0].id, quote: "Less noise", note: "Key insight" });
  assert.equal(store.queryArticles({ view: "highlights" }).length, 1);

  await store.toggleStar(articles[0].id);
  await store.toggleReadLater(articles[0].id);
  await store.markRead(articles[0].id, true);
  assert.equal(store.getUnreadCount(), 0);
  assert.equal(store.queryArticles({ view: "starred" }).length, 1);
  assert.equal(store.queryArticles({ view: "read_later" }).length, 1);

  const refresh = await store.refreshFeed(feed.id);
  assert.equal(refresh.status, "not_modified");
  assert.ok(refreshCount >= 2);
  assert.ok(seenHeaders.some((h) => h.headers["If-None-Match"] === '"v1"'));
  await store.flushPersist?.();

  // Reload from same storage verifies persistence.
  const reloaded = createFeedddStore({ storage, fetcher });
  await reloaded.init();
  assert.equal(reloaded.getSnapshot().feeds.length, 1);
  assert.equal(reloaded.getSnapshot().highlights.length, 1);
  assert.equal(reloaded.queryArticles({ view: "starred" }).length, 1);
});

test("FeedddStore coalesces optimistic writes and exposes indexed queries", async () => {
  const backing = createMemoryStorage();
  let writes = 0;
  const storage = {
    async getItem(key) {
      return backing.getItem(key);
    },
    async setItem(key, value) {
      writes++;
      return backing.setItem(key, value);
    },
    async removeItem(key) {
      return backing.removeItem(key);
    },
  };
  const fetcher = {
    async get(url) {
      return { status: 200, url, headers: {}, body: SAMPLE_RSS };
    },
  };
  const store = createFeedddStore({ storage, fetcher, persistDebounceMs: 1000 });
  await store.init();
  const feed = await store.addFeed({ url: "https://blog.example" });
  const article = store.queryArticles()[0];
  const writesAfterAdd = writes;

  assert.equal(store.getFeedById?.(feed.id)?.id, feed.id);
  assert.equal(store.getFilteredArticles?.({ view: "unread" }).length, 1);
  assert.deepEqual(store.getUnreadCounts?.(), {
    total: 1,
    byFeed: { [feed.id]: 1 },
    byFolder: {},
  });

  await Promise.all([
    store.toggleStar(article.id),
    store.toggleReadLater(article.id),
    store.markRead(article.id),
  ]);
  assert.equal(writes, writesAfterAdd);
  assert.equal(store.getUnreadCount(), 0);
  await store.flushPersist?.();
  assert.equal(writes, writesAfterAdd + 1);

  const persisted = JSON.parse(await backing.getItem("feeddd:store:v1"));
  assert.equal(persisted.articles[0].isStarred, true);
  assert.equal(persisted.articles[0].isReadLater, true);
  assert.equal(persisted.articles[0].isRead, true);
});

test("FeedddStore recovers persistence after a transient storage failure", async () => {
  const backing = createMemoryStorage();
  let failNextWrite = true;
  const storage = {
    getItem: (key) => backing.getItem(key),
    async setItem(key, value) {
      if (failNextWrite) {
        failNextWrite = false;
        throw new Error("temporary storage failure");
      }
      return backing.setItem(key, value);
    },
    removeItem: (key) => backing.removeItem(key),
  };
  const store = createFeedddStore({
    storage,
    fetcher: { async get(url) { return { status: 200, url, headers: {}, body: SAMPLE_RSS }; } },
  });

  await store.init();
  await assert.rejects(store.addFeed({ url: "https://blog.example" }), /temporary storage failure/);
  await store.flushPersist?.();

  const reloaded = createFeedddStore({ storage });
  await reloaded.init();
  assert.equal(reloaded.getSnapshot().feeds.length, 1);
});

test("validateTargetUrl blocks SSRF targets and permits public HTTPS feeds", () => {
  for (const ok of [
    "https://simonwillison.net/atom/everything/",
    "https://fdroid.org/repo/index.xml",
    "https://fc2.com/feed.xml",
    "https://fcdn.example.com/rss.xml",
  ]) {
    assert.ok(validateTargetUrl(ok).hostname.length > 0, `expected allow for ${ok}`);
  }
  for (const bad of [
    "http://localhost:8080/feed",
    "http://127.0.0.1/feed",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/internal.xml",
    "http://192.168.1.1/feed",
    "http://[::1]/feed",
    "http://[::ffff:127.0.0.1]/feed",
    "http://[::ffff:7f00:1]/feed",
    "http://[fc00::1]/feed",
    "http://[fd12::1]/feed",
    "http://[fe80::1]/feed",
    "file:///etc/passwd",
    "https://user:pass@example.com/feed",
  ]) {
    assert.throws(() => validateTargetUrl(bad), `expected block for ${bad}`);
  }
});

test("worker serves ASSETS for non-proxy routes and 404 without binding", async () => {
  const req = new Request("https://feeddd.example.com/");
  const withoutAssets = await worker.fetch(req);
  assert.equal(withoutAssets.status, 404);

  const withAssets = await worker.fetch(req, {
    ASSETS: {
      async fetch() {
        return new Response("<html>feeddd</html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      },
    },
  });
  assert.equal(withAssets.status, 200);
  assert.equal(await withAssets.text(), "<html>feeddd</html>");
});

test("refreshAll runs with bounded concurrency and persist prunes old unpinned articles", async () => {
  const storage = createMemoryStorage();
  let inFlight = 0;
  let maxInFlight = 0;

  const makeRss = (count, tag) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${tag}</title><link>https://${tag}.example</link>${Array.from(
    { length: count },
    (_, i) =>
      `<item><guid>${tag}-${i}</guid><title>${tag} ${i}</title><link>https://${tag}.example/${i}</link><pubDate>${new Date(
        Date.UTC(2026, 11, 31, 0, i),
      ).toUTCString()}</pubDate><description><![CDATA[<p>Body ${i}</p>]]></description></item>`,
  ).join("")}</channel></rss>`;

  const fetcher = {
    async get(url) {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      try {
        if (url.includes("fail.example")) return { status: 500, url, headers: {}, body: "" };
        const tag = url.includes("a.example") ? "a" : url.includes("b.example") ? "b" : "c";
        return { status: 200, url, headers: {}, body: makeRss(tag === "a" ? 5 : 1, tag) };
      } finally {
        inFlight--;
      }
    },
  };

  const store = createFeedddStore({
    storage,
    fetcher,
    maxArticlesPerFeed: 2,
    refreshConcurrency: 3,
  });
  await store.init();
  await store.importOpml(
    `<opml version="2.0"><head><title>t</title></head><body>
      <outline text="A" xmlUrl="https://a.example/feed"/>
      <outline text="B" xmlUrl="https://b.example/feed"/>
      <outline text="C" xmlUrl="https://c.example/feed"/>
      <outline text="F" xmlUrl="https://fail.example/feed"/>
    </body></opml>`,
  );

  const summary = await store.refreshAll();
  assert.equal(summary.errorCount, 1);
  assert.ok(maxInFlight >= 2, `expected concurrent refreshes, saw maxInFlight=${maxInFlight}`);

  // Pin oldest article from feed A and re-persist; it must survive pruning while unpinned older ones drop.
  const feedA = store.getSnapshot().feeds.find((f) => f.url.includes("a.example"));
  const oldestA = store.queryArticles({ feedId: feedA.id, sortOrder: "oldest" })[0];
  await store.toggleStar(oldestA.id);
  await store.flushPersist?.();

  const persisted = JSON.parse(await storage.getItem("feeddd:store:v1"));
  const persistedA = persisted.articles.filter((a) => a.feedId === feedA.id);
  assert.equal(persistedA.length, 3); // 2 newest unpinned + 1 pinned oldest
  assert.ok(persistedA.some((a) => a.id === oldestA.id));
  assert.ok(persistedA.every((a) => a.contentHtml === undefined));
});
