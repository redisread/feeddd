import {
  type Article,
  type ArticleFilter,
  DEFAULT_READER_PREFS,
  type DiscoveredFeed,
  type Feed,
  type FeedddStore,
  type FilterRule,
  type Folder,
  type FullTextResult,
  type Highlight,
  type OpmlImportResult,
  type ReaderPrefs,
  type RefreshFeedResult,
  type RefreshSummary,
  type StarterFeed,
  STORE_SCHEMA_VERSION,
  type StoreListener,
  type StoreSnapshot,
} from "../core/index.ts";

const now = Date.now();
const min = 60_000;
const hour = 60 * min;
const day = 24 * hour;

function makeInitialSnapshot(): StoreSnapshot {
  const folders: Folder[] = [
    { id: "f-ai", name: "AI & 工程", order: 0, createdAt: now - 30 * day },
    { id: "f-design", name: "设计与产品", order: 1, createdAt: now - 30 * day },
    { id: "f-indie", name: "独立开发", order: 2, createdAt: now - 30 * day },
  ];

  const feeds: Feed[] = [
    {
      id: "feed-1",
      url: "https://simonwillison.net/atom/everything/",
      siteUrl: "https://simonwillison.net",
      title: "Simon Willison's Weblog",
      description: "Notes on AI, SQLite, Python, and shipping small tools.",
      folderId: "f-ai",
      format: "atom",
      language: "en",
      lastFetchedAt: now - 12 * min,
      lastPublishedAt: now - 18 * min,
      health: "ok",
      errorCount: 0,
      createdAt: now - 20 * day,
    },
    {
      id: "feed-2",
      url: "https://jvns.ca/atom.xml",
      siteUrl: "https://jvns.ca",
      title: "Julia Evans",
      description: "Clear, curious guides to systems and networking.",
      folderId: "f-ai",
      format: "atom",
      language: "en",
      lastFetchedAt: now - 15 * min,
      lastPublishedAt: now - 2 * hour,
      health: "ok",
      errorCount: 0,
      createdAt: now - 20 * day,
    },
    {
      id: "feed-3",
      url: "https://www.ruanyifeng.com/blog/atom.xml",
      siteUrl: "https://www.ruanyifeng.com/blog/",
      title: "阮一峰的网络日志",
      description: "科技爱好者周刊与技术随笔。",
      folderId: "f-ai",
      format: "atom",
      language: "zh",
      lastFetchedAt: now - 40 * min,
      lastPublishedAt: now - 5 * hour,
      health: "ok",
      errorCount: 0,
      createdAt: now - 18 * day,
    },
    {
      id: "feed-4",
      url: "https://rauno.me/feed",
      siteUrl: "https://rauno.me",
      title: "Rauno Freiberg",
      description: "Interaction design, motion physics, and web craft.",
      folderId: "f-design",
      format: "rss",
      language: "en",
      lastFetchedAt: now - 25 * min,
      lastPublishedAt: now - 3 * hour,
      health: "ok",
      errorCount: 0,
      createdAt: now - 15 * day,
    },
    {
      id: "feed-5",
      url: "https://daringfireball.net/feeds/main",
      siteUrl: "https://daringfireball.net",
      title: "Daring Fireball",
      description: "Apple, software craft, and design criticism.",
      folderId: "f-design",
      format: "atom",
      language: "en",
      lastFetchedAt: now - 2 * day,
      lastPublishedAt: now - 2 * day,
      health: "stale",
      errorCount: 0,
      createdAt: now - 15 * day,
    },
    {
      id: "feed-6",
      url: "https://example.com/slow-feed.xml",
      siteUrl: "https://example.com",
      title: "Indie Craft Weekly",
      description: "Small team shipping diaries and pricing experiments.",
      folderId: "f-indie",
      format: "jsonfeed",
      language: "en",
      lastFetchedAt: now - 1 * hour,
      lastPublishedAt: now - 1 * day,
      health: "error",
      lastError: "请求超时（示例健康告警状态）",
      errorCount: 2,
      createdAt: now - 10 * day,
    },
  ];

  const articles: Article[] = [
    {
      id: "art-1",
      feedId: "feed-1",
      externalId: "sw-1",
      url: "https://simonwillison.net/2026/dec/31/local-first-rss/",
      title: "为什么本地优先（Local-first）的 RSS 阅读器体验更好",
      author: "Simon Willison",
      summary: "把抓取、缓存、全文提取和高亮笔记留在本地，翻页与搜索才能真正做到 0ms 响应，没有任何云端焦虑。",
      blocks: [
        {
          id: "b-1-1",
          type: "paragraph",
          text: "大多数阅读器变慢，并不是因为 XML 解析慢，而是每次点击、标记已读、切换文件夹都要等一次远端 API 往返。当你把数据状态完全放在本地内存中时，一切交互都回到了原生桌面应用的速度。",
        },
        {
          id: "b-1-2",
          type: "heading",
          level: 2,
          text: "双模式阅读：告别未读红点焦虑",
        },
        {
          id: "b-1-3",
          type: "paragraph",
          text: "Reeder Classic 擅长精确管理每一篇未读，但容易让人陷入“清零压力”；新版 Reeder 引入了 River 流，却牺牲了经典的文件夹效率。最好的设计是把两种模式变成顶部一个轻松切换的开关。",
        },
        {
          id: "b-1-4",
          type: "blockquote",
          text: "工具应该帮你保持好奇心，而不是把阅读变成第二份收件箱待办。",
        },
        {
          id: "b-1-5",
          type: "heading",
          level: 2,
          text: "轻量条件刷新",
        },
        {
          id: "b-1-6",
          type: "code",
          language: "http",
          code: "GET /atom.xml HTTP/1.1\nIf-None-Match: \"v2026-12-31\"\nIf-Modified-Since: Thu, 31 Dec 2026 08:00:00 GMT",
        },
        {
          id: "b-1-7",
          type: "list",
          ordered: false,
          items: [
            "点击任意段落即可快速添加高亮与批注",
            "按 j / k 上下切换文章，按 f 一键抓全文",
            "静音规则自动把噪音广告与标题党折叠",
          ],
        },
      ],
      publishedAt: now - 18 * min,
      fetchedAt: now - 12 * min,
      readTimeMinutes: 3,
      isRead: false,
      isStarred: true,
      isReadLater: false,
      isHighlightedByRule: true,
      tags: ["local-first", "rss"],
    },
    {
      id: "art-2",
      feedId: "feed-4",
      externalId: "rf-1",
      url: "https://rauno.me/craft/liquid-glass-reading",
      title: "克制的液态玻璃：内容区与控制层的材质分离原则",
      author: "Rauno Freiberg",
      summary: "控制层（导航栏、浮动胶囊、底部 TabBar）适合透明折射材质；正文阅读卡片应当始终保持温润高对比的纯纸墨表面。",
      blocks: [
        {
          id: "b-2-1",
          type: "paragraph",
          text: "优秀的阅读界面有一个共同特征：工具栏退到视觉边缘，让排版、字距与留白成为绝对主角。当你打开文章时，视线应该第一时间落在标题和第一行正文上。",
        },
        {
          id: "b-2-2",
          type: "heading",
          level: 2,
          text: "四套经得起长时间阅读的主题",
        },
        {
          id: "b-2-3",
          type: "list",
          ordered: true,
          items: [
            "Paper：暖白纸张底色，适合白天自然光",
            "Sepia：柔和羊皮纸色调，降低蓝光刺激",
            "Ink：低对比深岩灰，适合傍晚与弱光环境",
            "OLED：纯黑背景，夜间省电且零眩光",
          ],
        },
        {
          id: "b-2-4",
          type: "paragraph",
          text: "把字号（15–22）、行距（1.45–1.9）和栏宽（600–860）交给读者自己微调，比任何华丽装饰都更能提升阅读幸福感。",
        },
      ],
      publishedAt: now - 3 * hour,
      fetchedAt: now - 25 * min,
      readTimeMinutes: 4,
      isRead: false,
      isStarred: false,
      isReadLater: true,
      tags: ["design", "typography"],
    },
    {
      id: "art-3",
      feedId: "feed-2",
      externalId: "jv-1",
      url: "https://jvns.ca/blog/2026/12/31/http-etag/",
      title: "用 5 分钟搞懂 HTTP ETag 与条件请求",
      author: "Julia Evans",
      summary: "订阅 200 个 RSS 源时，ETag 和 304 Not Modified 可以省下 90% 的带宽和解析时间。",
      blocks: [
        {
          id: "b-3-1",
          type: "paragraph",
          text: "每次轮询 RSS 源时，服务端其实大多时候没有任何新内容。通过缓存响应头中的 ETag 与 Last-Modified，下一次请求只需返回 304 状态码，连 XML 正文都不用重新下载。",
        },
        {
          id: "b-3-2",
          type: "code",
          language: "text",
          code: "200 OK -> save ETag + body\n304 Not Modified -> skip parse, keep health='ok'",
        },
        {
          id: "b-3-3",
          type: "paragraph",
          text: "这不仅让刷新快了一个数量级，也对独立博客作者的服务器非常友好。",
        },
      ],
      publishedAt: now - 2 * hour,
      fetchedAt: now - 15 * min,
      readTimeMinutes: 2,
      isRead: false,
      isStarred: false,
      isReadLater: false,
      tags: ["networking", "http"],
    },
    {
      id: "art-4",
      feedId: "feed-3",
      externalId: "ryf-1",
      url: "https://www.ruanyifeng.com/blog/2026/12/weekly-issue-420.html",
      title: "科技爱好者周刊（第 420 期）：安静软件的回归",
      author: "阮一峰",
      summary: "越来越多人开始厌倦算法推荐流，重新回到 RSS、邮件通讯与离线笔记本等可控、安静的阅读工具。",
      blocks: [
        {
          id: "b-4-1",
          type: "paragraph",
          text: "本周看到一个很有共鸣的趋势：新一代开发者正在用跨平台原生框架重写经典效率工具——RSS 阅读器、待办清单、Markdown 笔记。它们不追逐信息流停留时长，而是追求启动瞬间可用、键盘全覆盖、数据可导出（OPML）。",
        },
        {
          id: "b-4-2",
          type: "blockquote",
          text: "安静的软件，尊重你的注意力。",
        },
      ],
      publishedAt: now - 5 * hour,
      fetchedAt: now - 40 * min,
      readTimeMinutes: 5,
      isRead: false,
      isStarred: true,
      isReadLater: false,
      tags: ["weekly", "indie"],
    },
    {
      id: "art-5",
      feedId: "feed-6",
      externalId: "icw-1",
      url: "https://example.com/posts/sponsor-promo",
      title: "[推广] 限时五折：某云服务年终促销",
      author: "Sponsor",
      summary: "这是一条用于演示静音规则过滤效果的示例广告条目，默认在未开启“显示已静音”时自动隐藏。",
      blocks: [
        {
          id: "b-5-1",
          type: "paragraph",
          text: "当你在「规则」面板启用关键词静音规则后，带有推广或广告字样的文章会自动降噪隐藏，还你清爽的阅读列表。",
        },
      ],
      publishedAt: now - 6 * hour,
      fetchedAt: now - 1 * hour,
      readTimeMinutes: 1,
      isRead: false,
      isStarred: false,
      isReadLater: false,
      isMuted: true,
    },
    {
      id: "art-6",
      feedId: "feed-5",
      externalId: "df-1",
      url: "https://daringfireball.net/2026/12/reeder_retrospective",
      title: "十年回顾：是什么让一款 RSS 阅读器经久不衰",
      author: "John Gruber",
      summary: "手势跟手度、字体排印细节、键盘快捷键肌肉记忆，以及从不打断你的订阅健康提示。",
      blocks: [
        {
          id: "b-6-1",
          type: "paragraph",
          text: "很多产品在发布第一天靠视觉惊艳，但真正让人打开一年的，是第 500 次按 j/k 切换文章时零延迟的手感，以及随时一键导出 OPML 带走所有订阅的安全感。",
        },
      ],
      publishedAt: now - 2 * day,
      fetchedAt: now - 2 * day,
      readTimeMinutes: 3,
      isRead: true,
      readAt: now - 1 * day,
      isStarred: false,
      isReadLater: false,
    },
  ];

  const highlights: Highlight[] = [
    {
      id: "hl-1",
      articleId: "art-1",
      feedId: "feed-1",
      blockId: "b-1-4",
      quote: "工具应该帮你保持好奇心，而不是把阅读变成第二份收件箱待办。",
      note: "这正是 Inbox ↔ River 双模式存在的意义。",
      color: "teal",
      createdAt: now - 10 * min,
      updatedAt: now - 10 * min,
    },
    {
      id: "hl-2",
      articleId: "art-4",
      feedId: "feed-3",
      blockId: "b-4-2",
      quote: "安静的软件，尊重你的注意力。",
      color: "yellow",
      createdAt: now - 2 * hour,
      updatedAt: now - 2 * hour,
    },
  ];

  const rules: FilterRule[] = [
    {
      id: "rule-1",
      name: "屏蔽推广广告",
      pattern: "[推广]",
      isRegex: false,
      action: "mute",
      target: "title",
      enabled: true,
      createdAt: now - 7 * day,
    },
    {
      id: "rule-2",
      name: "加权本地优先",
      pattern: "local-first|本地优先",
      isRegex: true,
      action: "highlight",
      target: "any",
      enabled: true,
      createdAt: now - 5 * day,
    },
  ];

  return {
    version: STORE_SCHEMA_VERSION,
    feeds,
    folders,
    articles,
    highlights,
    rules,
    prefs: { ...DEFAULT_READER_PREFS },
    lastRefreshAt: now - 12 * min,
    isRefreshing: false,
  };
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function createDemoStore(): FeedddStore {
  let snapshot = makeInitialSnapshot();
  const listeners = new Set<StoreListener>();

  const emit = () => {
    snapshot = { ...snapshot };
    for (const listener of listeners) listener(snapshot);
  };

  function applyFilter(items: Article[], filter: ArticleFilter = {}): Article[] {
    let result = [...items];
    if (!filter.includeMuted) {
      result = result.filter((a) => !a.isMuted);
    }
    if (filter.folderId !== undefined) {
      if (filter.folderId === null) {
        const uncategorized = new Set(
          snapshot.feeds.filter((f) => f.folderId === null).map((f) => f.id),
        );
        result = result.filter((a) => uncategorized.has(a.feedId));
      } else {
        const feedIds = new Set(
          snapshot.feeds.filter((f) => f.folderId === filter.folderId).map((f) => f.id),
        );
        result = result.filter((a) => feedIds.has(a.feedId));
      }
    }
    if (filter.feedId) {
      result = result.filter((a) => a.feedId === filter.feedId);
    }
    if (filter.view) {
      const todayCutoff = Date.now() - day;
      if (filter.view === "today") {
        result = result.filter((a) => a.publishedAt >= todayCutoff);
      } else if (filter.view === "unread") {
        result = result.filter((a) => !a.isRead);
      } else if (filter.view === "starred") {
        result = result.filter((a) => a.isStarred);
      } else if (filter.view === "read_later") {
        result = result.filter((a) => a.isReadLater);
      } else if (filter.view === "highlights") {
        const highlighted = new Set(snapshot.highlights.map((h) => h.articleId));
        result = result.filter((a) => highlighted.has(a.id));
      }
    }
    if (filter.unreadOnly) {
      result = result.filter((a) => !a.isRead);
    }
    if (filter.query?.trim()) {
      const q = filter.query.trim().toLowerCase();
      result = result.filter((a) => {
        const feedTitle = snapshot.feeds.find((f) => f.id === a.feedId)?.title ?? "";
        return (
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          (a.author?.toLowerCase().includes(q) ?? false) ||
          feedTitle.toLowerCase().includes(q)
        );
      });
    }
    const order = filter.sortOrder ?? snapshot.prefs.sortOrder;
    result.sort((a, b) =>
      order === "oldest" ? a.publishedAt - b.publishedAt : b.publishedAt - a.publishedAt,
    );
    if (filter.limit && filter.limit > 0) {
      result = result.slice(0, filter.limit);
    }
    return result;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async init(options?: { starterPack?: StarterFeed[] }) {
      if (options?.starterPack && options.starterPack.length > 0 && snapshot.feeds.length === 0) {
        emit();
      }
    },

    queryArticles: (filter) => applyFilter(snapshot.articles, filter),
    getArticle: (id) => snapshot.articles.find((a) => a.id === id),
    getFeed: (id) => snapshot.feeds.find((f) => f.id === id),
    getUnreadCount(scope) {
      return applyFilter(snapshot.articles, {
        feedId: scope?.feedId,
        folderId: scope?.folderId,
        unreadOnly: true,
      }).length;
    },
    getHighlightsForArticle: (articleId) =>
      snapshot.highlights.filter((h) => h.articleId === articleId),
    search: (query, limit = 50) => applyFilter(snapshot.articles, { query, limit }),

    async markRead(articleId, read = true) {
      snapshot.articles = snapshot.articles.map((a) =>
        a.id === articleId ? { ...a, isRead: read, readAt: read ? Date.now() : undefined } : a,
      );
      emit();
    },
    async markAllRead(scope) {
      const target = new Set(
        applyFilter(snapshot.articles, {
          feedId: scope?.feedId,
          folderId: scope?.folderId,
          view: scope?.view as ArticleFilter["view"],
          unreadOnly: true,
        }).map((a) => a.id),
      );
      const ts = Date.now();
      snapshot.articles = snapshot.articles.map((a) =>
        target.has(a.id) ? { ...a, isRead: true, readAt: ts } : a,
      );
      emit();
      return target.size;
    },
    async toggleStar(articleId) {
      let next = false;
      snapshot.articles = snapshot.articles.map((a) => {
        if (a.id !== articleId) return a;
        next = !a.isStarred;
        return { ...a, isStarred: next };
      });
      emit();
      return next;
    },
    async toggleReadLater(articleId) {
      let next = false;
      snapshot.articles = snapshot.articles.map((a) => {
        if (a.id !== articleId) return a;
        next = !a.isReadLater;
        return { ...a, isReadLater: next };
      });
      emit();
      return next;
    },

    async fetchFullText(articleId): Promise<FullTextResult> {
      const article = snapshot.articles.find((a) => a.id === articleId);
      if (!article) throw new Error("文章不存在");
      const fullTextBlocks = [
        ...article.blocks,
        {
          id: `${article.id}-ft-1`,
          type: "heading" as const,
          level: 3 as const,
          text: "原文补充段落（全文提取预览）",
        },
        {
          id: `${article.id}-ft-2`,
          type: "paragraph" as const,
          text: "已为你展开完整正文内容，去除侧栏、弹窗与追踪脚本。在 PR #2 真实引擎接入后，这里会直接提取源站 HTML 并转为结构化阅读块。",
        },
      ];
      const fetchedAt = Date.now();
      snapshot.articles = snapshot.articles.map((a) =>
        a.id === articleId ? { ...a, fullTextBlocks, fullTextFetchedAt: fetchedAt } : a,
      );
      emit();
      return { articleId, url: article.url, blocks: fullTextBlocks, fetchedAt, title: article.title };
    },

    async addHighlight(input) {
      const article = snapshot.articles.find((a) => a.id === input.articleId);
      if (!article) throw new Error("文章不存在");
      const ts = Date.now();
      const created: Highlight = {
        id: `hl-${ts}-${Math.floor(Math.random() * 1000)}`,
        articleId: input.articleId,
        feedId: article.feedId,
        blockId: input.blockId,
        quote: input.quote,
        note: input.note,
        color: input.color ?? "yellow",
        createdAt: ts,
        updatedAt: ts,
      };
      snapshot.highlights = [created, ...snapshot.highlights];
      emit();
      return created;
    },
    async updateHighlight(id, patch) {
      const ts = Date.now();
      snapshot.highlights = snapshot.highlights.map((h) =>
        h.id === id ? { ...h, ...patch, updatedAt: ts } : h,
      );
      emit();
    },
    async removeHighlight(id) {
      snapshot.highlights = snapshot.highlights.filter((h) => h.id !== id);
      emit();
    },

    async addFeed(input) {
      const id = `feed-${Date.now()}`;
      const url = input.url.trim();
      const title = input.title?.trim() || url.replace(/^https?:\/\//, "").split("/")[0] || url;
      const feed: Feed = {
        id,
        url,
        siteUrl: url,
        title,
        folderId: input.folderId ?? null,
        format: "rss",
        health: "ok",
        errorCount: 0,
        lastFetchedAt: Date.now(),
        createdAt: Date.now(),
      };
      snapshot.feeds = [...snapshot.feeds, feed];
      emit();
      return feed;
    },
    async updateFeed(id, patch) {
      snapshot.feeds = snapshot.feeds.map((f) => (f.id === id ? { ...f, ...patch } : f));
      emit();
    },
    async removeFeed(id) {
      snapshot.feeds = snapshot.feeds.filter((f) => f.id !== id);
      snapshot.articles = snapshot.articles.filter((a) => a.feedId !== id);
      emit();
    },
    async addFolder(name) {
      const folder: Folder = {
        id: `f-${Date.now()}`,
        name: name.trim(),
        order: snapshot.folders.length,
        createdAt: Date.now(),
      };
      snapshot.folders = [...snapshot.folders, folder];
      emit();
      return folder;
    },
    async renameFolder(id, name) {
      snapshot.folders = snapshot.folders.map((f) =>
        f.id === id ? { ...f, name: name.trim() } : f,
      );
      emit();
    },
    async removeFolder(id) {
      snapshot.folders = snapshot.folders.filter((f) => f.id !== id);
      snapshot.feeds = snapshot.feeds.map((f) => (f.folderId === id ? { ...f, folderId: null } : f));
      emit();
    },

    async discoverFeeds(siteUrl): Promise<DiscoveredFeed[]> {
      const clean = siteUrl.trim().replace(/\/+$/, "");
      if (!clean) return [];
      const base = clean.startsWith("http") ? clean : `https://${clean}`;
      return [
        { url: `${base}/feed.xml`, title: `${base} RSS Feed`, format: "rss" },
        { url: `${base}/atom.xml`, title: `${base} Atom Feed`, format: "atom" },
      ];
    },
    async refreshFeed(feedId): Promise<RefreshFeedResult> {
      snapshot.feeds = snapshot.feeds.map((f) =>
        f.id === feedId ? { ...f, lastFetchedAt: Date.now(), health: "ok", errorCount: 0 } : f,
      );
      emit();
      return { feedId, status: "not_modified", addedCount: 0 };
    },
    async refreshAll(): Promise<RefreshSummary> {
      const startedAt = Date.now();
      snapshot.isRefreshing = true;
      emit();
      const results = snapshot.feeds.map((f) => ({
        feedId: f.id,
        status: "not_modified" as const,
        addedCount: 0,
      }));
      snapshot.isRefreshing = false;
      snapshot.lastRefreshAt = Date.now();
      emit();
      return { startedAt, finishedAt: Date.now(), results, totalAdded: 0, errorCount: 0 };
    },

    async importOpml(xml): Promise<OpmlImportResult> {
      const matches = [...xml.matchAll(/xmlUrl=["']([^"']+)["']/gi)];
      let feedsAdded = 0;
      let feedsSkipped = 0;
      for (const m of matches) {
        const url = m[1];
        if (!url) continue;
        if (snapshot.feeds.some((f) => f.url === url)) {
          feedsSkipped++;
          continue;
        }
        await this.addFeed({ url });
        feedsAdded++;
      }
      return { foldersAdded: 0, feedsAdded, feedsSkipped, errors: [] };
    },
    exportOpml() {
      const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<opml version="2.0">',
        "  <head><title>feeddd Subscriptions</title></head>",
        "  <body>",
      ];
      for (const folder of snapshot.folders) {
        lines.push(`    <outline text="${escapeXml(folder.name)}" title="${escapeXml(folder.name)}">`);
        for (const feed of snapshot.feeds.filter((f) => f.folderId === folder.id)) {
          lines.push(
            `      <outline type="rss" text="${escapeXml(feed.title)}" title="${escapeXml(feed.title)}" xmlUrl="${escapeXml(feed.url)}" htmlUrl="${escapeXml(feed.siteUrl)}" />`,
          );
        }
        lines.push("    </outline>");
      }
      lines.push("  </body>", "</opml>");
      return lines.join("\n");
    },

    async addRule(input) {
      const rule: FilterRule = {
        ...input,
        id: `rule-${Date.now()}`,
        createdAt: Date.now(),
      };
      snapshot.rules = [rule, ...snapshot.rules];
      emit();
      return rule;
    },
    async updateRule(id, patch) {
      snapshot.rules = snapshot.rules.map((r) => (r.id === id ? { ...r, ...patch } : r));
      emit();
    },
    async removeRule(id) {
      snapshot.rules = snapshot.rules.filter((r) => r.id !== id);
      emit();
    },

    async updatePrefs(patch) {
      snapshot.prefs = { ...snapshot.prefs, ...patch };
      emit();
      return snapshot.prefs;
    },
  };
}
