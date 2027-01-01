import type {
  DiscoveredFeed,
  FeedddStore,
  FullTextResult,
  HttpFetcher,
  KeyValueStorage,
  OpmlImportResult,
  RefreshFeedResult,
  RefreshSummary,
  StoreListener,
} from "./contracts.ts";
import { createEmptySnapshot, DEFAULT_READER_PREFS, STORE_SCHEMA_VERSION } from "./defaults.ts";
import { discoverFeeds, parseFeed } from "./feed-parser.ts";
import { extractMainContent, htmlToReaderBlocks, resolveUrl } from "./html.ts";
import { exportOpml, parseOpml } from "./opml.ts";
import { evaluateRules } from "./rules.ts";
import { createHttpFetcher, createMemoryStorage } from "./storage.ts";
import type {
  Article,
  ArticleFilter,
  Feed,
  FilterRule,
  Folder,
  Highlight,
  ReaderPrefs,
  StarterFeed,
  StoreSnapshot,
} from "./types.ts";

const STORAGE_KEY = "feeddd:store:v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_CONCURRENCY = 5;
const MAX_ARTICLES_PER_FEED = 40;

export interface CreateFeedddStoreOptions {
  storage?: KeyValueStorage;
  fetcher?: HttpFetcher;
  now?: () => number;
  generateId?: (prefix: string) => string;
  storageKey?: string;
  maxArticlesPerFeed?: number;
  refreshConcurrency?: number;
  persistDebounceMs?: number;
}

function defaultIdGenerator(): (prefix: string) => string {
  let seq = 0;
  return (prefix: string) =>
    `${prefix}_${Date.now().toString(36)}_${(++seq).toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeFeedUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Feed URL cannot be empty");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https feed URLs are supported");
  }
  return parsed.href;
}

function articleMatchesQuery(article: Article, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  if (article.title.toLowerCase().includes(needle)) return true;
  if (article.summary.toLowerCase().includes(needle)) return true;
  if (article.author?.toLowerCase().includes(needle)) return true;
  if (article.tags?.some((tag) => tag.toLowerCase().includes(needle))) return true;
  const blocks = article.fullTextBlocks ?? article.blocks;
  for (const block of blocks) {
    if (
      (block.type === "paragraph" || block.type === "heading" || block.type === "blockquote") &&
      block.text.toLowerCase().includes(needle)
    ) {
      return true;
    }
    if (block.type === "list" && block.items.some((i) => i.toLowerCase().includes(needle))) {
      return true;
    }
  }
  return false;
}

function cloneSnapshot(state: StoreSnapshot): StoreSnapshot {
  return {
    ...state,
    feeds: state.feeds.slice(),
    folders: state.folders.slice(),
    articles: state.articles.slice(),
    highlights: state.highlights.slice(),
    rules: state.rules.slice(),
    prefs: { ...state.prefs },
  };
}

export function createFeedddStore(options: CreateFeedddStoreOptions = {}): FeedddStore {
  const storage = options.storage ?? createMemoryStorage();
  const fetcher = options.fetcher ?? createHttpFetcher();
  const now = options.now ?? (() => Date.now());
  const makeId = options.generateId ?? defaultIdGenerator();
  const storageKey = options.storageKey ?? STORAGE_KEY;
  const maxArticlesPerFeed = options.maxArticlesPerFeed ?? MAX_ARTICLES_PER_FEED;
  const refreshConcurrency = Math.max(1, options.refreshConcurrency ?? REFRESH_CONCURRENCY);
  const persistDebounceMs = Math.max(0, options.persistDebounceMs ?? 350);

  let state: StoreSnapshot = createEmptySnapshot();
  const listeners = new Set<StoreListener>();
  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  let persistQueued = false;
  let persistVersion = 0;
  let persistedVersion = 0;
  let persistChain = Promise.resolve();
  let persistError: unknown;

  let indexedFeeds: Feed[] | undefined;
  let indexedArticles: Article[] | undefined;
  let indexedFeedById = new Map<string, Feed>();
  let indexedArticleById = new Map<string, Article>();
  const filteredCache = new Map<string, { feeds: Feed[]; articles: Article[]; highlights: Highlight[]; prefs: ReaderPrefs; day: number; result: Article[] }>();
  const unreadCache = new Map<string, { feeds: Feed[]; articles: Article[]; result: number }>();
  let unreadCountsCache: { feeds: Feed[]; articles: Article[]; result: { total: number; byFeed: Record<string, number>; byFolder: Record<string, number> } } | undefined;

  const ensureIndexes = () => {
    if (indexedFeeds === state.feeds && indexedArticles === state.articles) return;
    indexedFeeds = state.feeds;
    indexedArticles = state.articles;
    indexedFeedById = new Map(state.feeds.map((feed) => [feed.id, feed]));
    indexedArticleById = new Map(state.articles.map((article) => [article.id, article]));
  };

  const emit = () => {
    const snap = cloneSnapshot(state);
    for (const listener of listeners) {
      listener(snap);
    }
  };

  const pruneArticlesForStorage = (articles: Article[], highlights: Highlight[]): Article[] => {
    const highlightedIds = new Set(highlights.map((h) => h.articleId));
    const perFeedCount = new Map<string, number>();
    const sorted = [...articles].sort((a, b) => b.publishedAt - a.publishedAt);
    const kept: Article[] = [];

    for (const article of sorted) {
      const pinned = article.isStarred || article.isReadLater || highlightedIds.has(article.id);
      if (!pinned) {
        const count = perFeedCount.get(article.feedId) ?? 0;
        if (count >= maxArticlesPerFeed) continue;
        perFeedCount.set(article.feedId, count + 1);
      }
      // Drop bulky raw HTML once structured blocks exist to stay inside NSH Storage quotas.
      if (article.blocks.length > 0 && article.contentHtml !== undefined) {
        const { contentHtml: _drop, ...compact } = article;
        kept.push(compact);
      } else {
        kept.push(article);
      }
    }
    return kept;
  };

  const writeSnapshot = async () => {
    const payload = JSON.stringify({
      ...state,
      articles: pruneArticlesForStorage(state.articles, state.highlights),
      isRefreshing: false,
    });
    await storage.setItem(storageKey, payload);
  };

  const persistNow = async () => {
    if (persistTimer !== undefined) {
      clearTimeout(persistTimer);
      persistTimer = undefined;
    }
    persistQueued = false;
    const version = persistVersion;
    persistChain = persistChain.catch(() => undefined).then(async () => {
      try {
        await writeSnapshot();
        persistedVersion = version;
        persistError = undefined;
      } catch (error) {
        persistError = error;
        throw error;
      }
    });
    await persistChain;
  };

  const schedulePersist = () => {
    persistQueued = true;
    if (persistTimer !== undefined) clearTimeout(persistTimer);
    if (persistDebounceMs === 0) {
      persistTimer = undefined;
      void persistNow().catch(() => undefined);
      return;
    }
    persistTimer = setTimeout(() => {
      persistTimer = undefined;
      void persistNow().catch(() => undefined);
    }, persistDebounceMs);
  };

  const markDirty = () => {
    persistVersion++;
    schedulePersist();
  };

  const flushPersist = async () => {
    if (persistQueued || persistedVersion !== persistVersion || persistError !== undefined) await persistNow();
    await persistChain;
    if (persistError !== undefined) throw persistError;
  };

  const applyRulesToAll = () => {
    const feedMap = new Map(state.feeds.map((feed) => [feed.id, feed]));
    state.articles = state.articles.map((article) => {
      const evalResult = evaluateRules(article, feedMap.get(article.feedId), state.rules);
      return {
        ...article,
        isMuted: evalResult.muted,
        isHighlightedByRule: evalResult.highlighted,
        isStarred: evalResult.shouldStar ? true : article.isStarred,
      };
    });
  };

  const ensureFolder = (folderName: string | undefined): string | null => {
    const trimmed = folderName?.trim();
    if (!trimmed) return null;
    const existing = state.folders.find(
      (folder) => folder.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) return existing.id;
    const folder: Folder = {
      id: makeId("fld"),
      name: trimmed,
      order: state.folders.length,
      createdAt: now(),
    };
    state.folders = [...state.folders, folder];
    return folder.id;
  };

  const mergeParsedArticles = (feed: Feed, parsedArticles: ReturnType<typeof parseFeed>["articles"]): number => {
    const existingIds = new Set(
      state.articles
        .filter((a) => a.feedId === feed.id)
        .map((a) => a.externalId),
    );
    const fetchedAt = now();
    const additions: Article[] = [];

    for (const item of parsedArticles) {
      if (existingIds.has(item.externalId)) continue;
      existingIds.add(item.externalId);
      const base: Article = {
        id: makeId("art"),
        feedId: feed.id,
        externalId: item.externalId,
        url: item.url,
        title: item.title,
        author: item.author,
        summary: item.summary,
        contentHtml: item.contentHtml,
        blocks: item.blocks,
        coverImageUrl: item.coverImageUrl,
        publishedAt: item.publishedAt,
        fetchedAt,
        readTimeMinutes: item.readTimeMinutes,
        isRead: false,
        isStarred: false,
        isReadLater: false,
        tags: item.tags,
      };
      const evalResult = evaluateRules(base, feed, state.rules);
      base.isMuted = evalResult.muted;
      base.isHighlightedByRule = evalResult.highlighted;
      if (evalResult.shouldStar) base.isStarred = true;
      additions.push(base);
    }

    if (additions.length > 0) {
      state.articles = [...additions, ...state.articles];
    }
    return additions.length;
  };

  const refreshSingleFeed = async (feedId: string, emitAfter: boolean): Promise<RefreshFeedResult> => {
    const idx = state.feeds.findIndex((f) => f.id === feedId);
    if (idx === -1) {
      return { feedId, status: "error", addedCount: 0, error: "Feed not found" };
    }
    const current = state.feeds[idx];
    const reqHeaders: Record<string, string> = {
      Accept: "application/atom+xml, application/rss+xml, application/feed+json, application/xml, text/xml;q=0.9, */*;q=0.1",
    };
    if (current.etag) reqHeaders["If-None-Match"] = current.etag;
    if (current.lastModified) reqHeaders["If-Modified-Since"] = current.lastModified;

    try {
      const response = await fetcher.get(current.url, reqHeaders);
      const checkedAt = now();
      if (response.status === 304) {
        state.feeds = state.feeds.map((f) =>
          f.id === feedId ? { ...f, lastFetchedAt: checkedAt, health: "ok", lastError: undefined, errorCount: 0 } : f,
        );
        if (emitAfter) {
          await persistNow();
          emit();
        }
        return { feedId, status: "not_modified", addedCount: 0 };
      }

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`HTTP ${response.status}`);
      }

      const parsed = parseFeed(response.body, current.url, checkedAt);
      const addedCount = mergeParsedArticles(current, parsed.articles);
      const newestPublished = parsed.articles.reduce<number | undefined>(
        (max, item) => (max === undefined || item.publishedAt > max ? item.publishedAt : max),
        current.lastPublishedAt,
      );

      state.feeds = state.feeds.map((f) =>
        f.id === feedId
          ? {
              ...f,
              title: f.title || parsed.title,
              siteUrl: f.siteUrl || parsed.siteUrl,
              description: f.description ?? parsed.description,
              iconUrl: f.iconUrl ?? parsed.iconUrl,
              language: f.language ?? parsed.language,
              format: parsed.format,
              etag: response.headers.etag ?? f.etag,
              lastModified: response.headers["last-modified"] ?? f.lastModified,
              lastFetchedAt: checkedAt,
              lastPublishedAt: newestPublished,
              health: "ok",
              lastError: undefined,
              errorCount: 0,
            }
          : f,
      );

      if (emitAfter) {
        await persistNow();
        emit();
      }
      return { feedId, status: "updated", addedCount };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      state.feeds = state.feeds.map((f) =>
        f.id === feedId
          ? {
              ...f,
              lastFetchedAt: now(),
              health: "error",
              lastError: message,
              errorCount: f.errorCount + 1,
            }
          : f,
      );
      if (emitAfter) {
        await persistNow();
        emit();
      }
      return { feedId, status: "error", addedCount: 0, error: message };
    }
  };

  const queryArticles = (filter: ArticleFilter = {}): Article[] => {
    ensureIndexes();
    const view = filter.view ?? "all";
    const sortOrder = filter.sortOrder ?? state.prefs.sortOrder;
    const includeMuted = filter.includeMuted ?? false;
    const cacheKey = JSON.stringify({ ...filter, view, sortOrder, includeMuted });
    const day = Math.floor(now() / DAY_MS);
    const cached = filteredCache.get(cacheKey);
    if (
      cached &&
      cached.feeds === state.feeds &&
      cached.articles === state.articles &&
      cached.highlights === state.highlights &&
      cached.prefs === state.prefs &&
      cached.day === day
    ) {
      return cached.result.slice();
    }

    const feedMap = indexedFeedById;
    const highlightedArticleIds = new Set(state.highlights.map((h) => h.articleId));
    const cutoffToday = now() - DAY_MS;
    let result = state.articles.filter((article) => {
      if (!includeMuted && article.isMuted && view !== "starred" && view !== "read_later" && view !== "highlights") {
        return false;
      }
      if (filter.feedId !== undefined && filter.feedId !== null && article.feedId !== filter.feedId) {
        return false;
      }
      if (filter.folderId !== undefined) {
        const feed = feedMap.get(article.feedId);
        if ((feed?.folderId ?? null) !== filter.folderId) return false;
      }
      if (filter.unreadOnly && article.isRead) return false;

      if (view === "today" && article.publishedAt < cutoffToday) return false;
      if (view === "unread" && article.isRead) return false;
      if (view === "starred" && !article.isStarred) return false;
      if (view === "read_later" && !article.isReadLater) return false;
      if (view === "highlights" && !highlightedArticleIds.has(article.id)) return false;

      if (filter.query && !articleMatchesQuery(article, filter.query)) return false;
      return true;
    });

    result.sort((a, b) =>
      sortOrder === "oldest" ? a.publishedAt - b.publishedAt : b.publishedAt - a.publishedAt,
    );
    if (filter.limit && filter.limit > 0) result = result.slice(0, filter.limit);
    filteredCache.set(cacheKey, {
      feeds: state.feeds,
      articles: state.articles,
      highlights: state.highlights,
      prefs: state.prefs,
      day,
      result,
    });
    if (filteredCache.size > 128) {
      const oldestKey = filteredCache.keys().next().value;
      if (oldestKey !== undefined) filteredCache.delete(oldestKey);
    }
    return result.slice();
  };

  const store: FeedddStore = {
    getSnapshot() {
      return cloneSnapshot(state);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async init(initOptions) {
      const raw = await storage.getItem(storageKey);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
          state = {
            version: STORE_SCHEMA_VERSION,
            feeds: Array.isArray(parsed.feeds) ? parsed.feeds : [],
            folders: Array.isArray(parsed.folders) ? parsed.folders : [],
            articles: Array.isArray(parsed.articles) ? parsed.articles : [],
            highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
            rules: Array.isArray(parsed.rules) ? parsed.rules : [],
            prefs: { ...DEFAULT_READER_PREFS, ...(parsed.prefs ?? {}) },
            lastRefreshAt: parsed.lastRefreshAt,
            isRefreshing: false,
          };
          applyRulesToAll();
        } catch {
          state = createEmptySnapshot();
        }
      }

      if (state.feeds.length === 0 && initOptions?.starterPack?.length) {
        const createdAt = now();
        const feeds: Feed[] = initOptions.starterPack.map((starter: StarterFeed) => ({
          id: makeId("feed"),
          url: starter.url,
          siteUrl: starter.siteUrl,
          title: starter.title,
          description: starter.description,
          folderId: ensureFolder(starter.folderName),
          format: starter.format ?? "rss",
          language: starter.language,
          health: "ok",
          errorCount: 0,
          createdAt,
        }));
        state.feeds = feeds;
        await persistNow();
      }

      emit();
    },

    queryArticles,

    getArticle(id) {
      ensureIndexes();
      return indexedArticleById.get(id);
    },

    getFeed(id) {
      ensureIndexes();
      return indexedFeedById.get(id);
    },

    getFeedById(id) {
      ensureIndexes();
      return indexedFeedById.get(id);
    },

    getUnreadCount(scope) {
      ensureIndexes();
      const cacheKey = JSON.stringify(scope ?? {});
      const cached = unreadCache.get(cacheKey);
      if (cached && cached.feeds === state.feeds && cached.articles === state.articles) return cached.result;
      const feedMap = indexedFeedById;
      let count = 0;
      for (const article of state.articles) {
        if (article.isRead || article.isMuted) continue;
        if (scope?.feedId && article.feedId !== scope.feedId) continue;
        if (scope?.folderId !== undefined) {
          const feed = feedMap.get(article.feedId);
          if ((feed?.folderId ?? null) !== scope.folderId) continue;
        }
        count++;
      }
      unreadCache.set(cacheKey, { feeds: state.feeds, articles: state.articles, result: count });
      return count;
    },

    getUnreadCounts() {
      ensureIndexes();
      if (
        unreadCountsCache?.feeds === state.feeds &&
        unreadCountsCache.articles === state.articles
      ) {
        const { total, byFeed, byFolder } = unreadCountsCache.result;
        return { total, byFeed: { ...byFeed }, byFolder: { ...byFolder } };
      }
      const byFeed: Record<string, number> = {};
      const byFolder: Record<string, number> = {};
      let total = 0;
      for (const article of state.articles) {
        if (article.isRead || article.isMuted) continue;
        total++;
        byFeed[article.feedId] = (byFeed[article.feedId] ?? 0) + 1;
        const folderId = indexedFeedById.get(article.feedId)?.folderId;
        if (folderId) byFolder[folderId] = (byFolder[folderId] ?? 0) + 1;
      }
      unreadCountsCache = { feeds: state.feeds, articles: state.articles, result: { total, byFeed, byFolder } };
      return { total, byFeed: { ...byFeed }, byFolder: { ...byFolder } };
    },

    getFilteredArticles(filter) {
      return queryArticles(filter);
    },

    flushPersist,

    getHighlightsForArticle(articleId) {
      return state.highlights
        .filter((h) => h.articleId === articleId)
        .sort((a, b) => a.createdAt - b.createdAt);
    },

    search(query, limit = 50) {
      return queryArticles({ query, includeMuted: true, limit });
    },

    async markRead(articleId, read = true) {
      const stamp = read ? now() : undefined;
      let changed = false;
      state.articles = state.articles.map((article) => {
        if (article.id !== articleId || article.isRead === read) return article;
        changed = true;
        return { ...article, isRead: read, readAt: stamp };
      });
      if (!changed) return;
      markDirty();
      emit();
    },

    async markAllRead(scope) {
      const candidates = new Set(
        queryArticles({
          feedId: scope?.feedId,
          folderId: scope?.folderId,
          view: scope?.view === "today" ? "today" : "unread",
          includeMuted: false,
        }).map((a) => a.id),
      );
      if (candidates.size === 0) return 0;
      const stamp = now();
      let updated = 0;
      state.articles = state.articles.map((article) => {
        if (!candidates.has(article.id) || article.isRead) return article;
        updated++;
        return { ...article, isRead: true, readAt: stamp };
      });
      if (updated > 0) {
        markDirty();
        emit();
      }
      return updated;
    },

    async toggleStar(articleId) {
      const article = state.articles.find((item) => item.id === articleId);
      if (!article) return false;
      const next = !article.isStarred;
      state.articles = state.articles.map((item) =>
        item.id === articleId ? { ...item, isStarred: next } : item,
      );
      markDirty();
      emit();
      return next;
    },

    async toggleReadLater(articleId) {
      const article = state.articles.find((item) => item.id === articleId);
      if (!article) return false;
      const next = !article.isReadLater;
      state.articles = state.articles.map((item) =>
        item.id === articleId ? { ...item, isReadLater: next } : item,
      );
      markDirty();
      emit();
      return next;
    },

    async fetchFullText(articleId): Promise<FullTextResult> {
      const article = state.articles.find((a) => a.id === articleId);
      if (!article) throw new Error("Article not found");
      const response = await fetcher.get(article.url, {
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Failed to fetch article: HTTP ${response.status}`);
      }
      const extracted = extractMainContent(response.body);
      const blocks = htmlToReaderBlocks(extracted.html, response.url || article.url);
      const fetchedAt = now();
      state.articles = state.articles.map((a) =>
        a.id === articleId ? { ...a, fullTextBlocks: blocks, fullTextFetchedAt: fetchedAt } : a,
      );
      await persistNow();
      emit();
      return {
        articleId,
        url: response.url || article.url,
        blocks,
        fetchedAt,
        title: extracted.title,
      };
    },

    async addHighlight(input) {
      const article = state.articles.find((a) => a.id === input.articleId);
      if (!article) throw new Error("Article not found");
      const ts = now();
      const highlight: Highlight = {
        id: makeId("hl"),
        articleId: input.articleId,
        feedId: article.feedId,
        blockId: input.blockId,
        quote: input.quote.trim(),
        note: input.note?.trim() || undefined,
        color: input.color ?? "yellow",
        createdAt: ts,
        updatedAt: ts,
      };
      state.highlights = [highlight, ...state.highlights];
      markDirty();
      emit();
      return highlight;
    },

    async updateHighlight(id, patch) {
      const ts = now();
      let changed = false;
      state.highlights = state.highlights.map((h) => {
        if (h.id !== id) return h;
        changed = true;
        return {
          ...h,
          note: patch.note !== undefined ? patch.note.trim() || undefined : h.note,
          color: patch.color ?? h.color,
          updatedAt: ts,
        };
      });
      if (!changed) return;
      markDirty();
      emit();
    },

    async removeHighlight(id) {
      const next = state.highlights.filter((h) => h.id !== id);
      if (next.length === state.highlights.length) return;
      state.highlights = next;
      markDirty();
      emit();
    },

    async addFeed(input) {
      const url = normalizeFeedUrl(input.url);
      const existing = state.feeds.find((f) => f.url === url);
      if (existing) return existing;

      const response = await fetcher.get(url, {
        Accept:
          "application/atom+xml, application/rss+xml, application/feed+json, application/xml, text/xml, text/html;q=0.8",
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Failed to fetch feed: HTTP ${response.status}`);
      }

      let feedUrl = response.url || url;
      let feedResponse = response;
      let body = response.body;
      let parsed;
      try {
        parsed = parseFeed(body, feedUrl, now());
      } catch {
        const discovered = discoverFeeds(body, feedUrl);
        if (discovered.length === 0) {
          throw new Error("No RSS, Atom, or JSON Feed found at that URL");
        }
        feedUrl = discovered[0].url;
        feedResponse = await fetcher.get(feedUrl);
        if (feedResponse.status < 200 || feedResponse.status >= 300) {
          throw new Error(`Failed to fetch discovered feed: HTTP ${feedResponse.status}`);
        }
        body = feedResponse.body;
        parsed = parseFeed(body, feedUrl, now());
      }

      const duplicate = state.feeds.find((f) => f.url === feedUrl);
      if (duplicate) return duplicate;

      const checkedAt = now();
      const feed: Feed = {
        id: makeId("feed"),
        url: feedUrl,
        siteUrl: resolveUrl(parsed.siteUrl, feedUrl) ?? feedUrl,
        title: input.title?.trim() || parsed.title,
        description: parsed.description,
        iconUrl: parsed.iconUrl,
        folderId: input.folderId ?? null,
        format: parsed.format,
        language: parsed.language,
        etag: feedResponse.headers.etag,
        lastModified: feedResponse.headers["last-modified"],
        lastFetchedAt: checkedAt,
        lastPublishedAt: parsed.articles.reduce<number | undefined>(
          (max, item) => (max === undefined || item.publishedAt > max ? item.publishedAt : max),
          undefined,
        ),
        health: "ok",
        errorCount: 0,
        createdAt: checkedAt,
      };
      state.feeds = [...state.feeds, feed];
      mergeParsedArticles(feed, parsed.articles);
      await persistNow();
      emit();
      return feed;
    },

    async updateFeed(id, patch) {
      state.feeds = state.feeds.map((f) => (f.id === id ? { ...f, ...patch } : f));
      if (patch.muted !== undefined || patch.folderId !== undefined) {
        applyRulesToAll();
      }
      await persistNow();
      emit();
    },

    async removeFeed(id) {
      state.feeds = state.feeds.filter((f) => f.id !== id);
      state.articles = state.articles.filter((a) => a.feedId !== id);
      state.highlights = state.highlights.filter((h) => h.feedId !== id);
      state.rules = state.rules.filter((r) => r.feedId !== id);
      await persistNow();
      emit();
    },

    async addFolder(name) {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Folder name cannot be empty");
      const folder: Folder = {
        id: makeId("fld"),
        name: trimmed,
        order: state.folders.length,
        createdAt: now(),
      };
      state.folders = [...state.folders, folder];
      await persistNow();
      emit();
      return folder;
    },

    async renameFolder(id, name) {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Folder name cannot be empty");
      state.folders = state.folders.map((f) => (f.id === id ? { ...f, name: trimmed } : f));
      await persistNow();
      emit();
    },

    async removeFolder(id) {
      state.folders = state.folders.filter((f) => f.id !== id);
      state.feeds = state.feeds.map((f) => (f.folderId === id ? { ...f, folderId: null } : f));
      state.rules = state.rules.map((r) => (r.folderId === id ? { ...r, folderId: undefined } : r));
      await persistNow();
      emit();
    },

    async discoverFeeds(siteUrl): Promise<DiscoveredFeed[]> {
      const url = normalizeFeedUrl(siteUrl);
      const response = await fetcher.get(url);
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`HTTP ${response.status}`);
      }
      return discoverFeeds(response.body, response.url || url);
    },

    async refreshFeed(feedId) {
      return refreshSingleFeed(feedId, true);
    },

    async refreshAll(): Promise<RefreshSummary> {
      const startedAt = now();
      state.isRefreshing = true;
      emit();

      const feedIds = state.feeds.map((f) => f.id);
      const results: RefreshFeedResult[] = new Array(feedIds.length);
      let cursor = 0;
      let lastProgressEmitAt = startedAt - 200;

      const worker = async () => {
        while (cursor < feedIds.length) {
          const idx = cursor++;
          results[idx] = await refreshSingleFeed(feedIds[idx], false);
          const progressAt = now();
          if (progressAt - lastProgressEmitAt >= 200) {
            lastProgressEmitAt = progressAt;
            emit();
          }
        }
      };

      const workerCount = Math.min(refreshConcurrency, feedIds.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      const finishedAt = now();
      state.isRefreshing = false;
      state.lastRefreshAt = finishedAt;
      await persistNow();
      emit();

      return {
        startedAt,
        finishedAt,
        results,
        totalAdded: results.reduce((sum, r) => sum + r.addedCount, 0),
        errorCount: results.filter((r) => r.status === "error").length,
      };
    },

    async importOpml(xml): Promise<OpmlImportResult> {
      const parsed = parseOpml(xml);
      const folderBefore = state.folders.length;
      const existingUrls = new Set(state.feeds.map((f) => f.url));
      let feedsAdded = 0;
      let feedsSkipped = 0;
      const errors: string[] = [];

      for (const item of parsed.feeds) {
        try {
          const url = normalizeFeedUrl(item.url);
          if (existingUrls.has(url)) {
            feedsSkipped++;
            continue;
          }
          existingUrls.add(url);
          const folderId = ensureFolder(item.folderName);
          const feed: Feed = {
            id: makeId("feed"),
            url,
            siteUrl: item.siteUrl,
            title: item.title,
            folderId,
            format: "rss",
            health: "ok",
            errorCount: 0,
            createdAt: now(),
          };
          state.feeds = [...state.feeds, feed];
          feedsAdded++;
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }

      await persistNow();
      emit();
      return {
        foldersAdded: state.folders.length - folderBefore,
        feedsAdded,
        feedsSkipped,
        errors,
      };
    },

    exportOpml() {
      return exportOpml(state.folders, state.feeds);
    },

    async addRule(input) {
      const rule: FilterRule = {
        ...input,
        id: makeId("rule"),
        createdAt: now(),
      };
      state.rules = [rule, ...state.rules];
      applyRulesToAll();
      await persistNow();
      emit();
      return rule;
    },

    async updateRule(id, patch) {
      state.rules = state.rules.map((r) => (r.id === id ? { ...r, ...patch } : r));
      applyRulesToAll();
      await persistNow();
      emit();
    },

    async removeRule(id) {
      state.rules = state.rules.filter((r) => r.id !== id);
      applyRulesToAll();
      await persistNow();
      emit();
    },

    async updatePrefs(patch): Promise<ReaderPrefs> {
      state.prefs = { ...state.prefs, ...patch };
      markDirty();
      emit();
      return { ...state.prefs };
    },
  };

  return store;
}
