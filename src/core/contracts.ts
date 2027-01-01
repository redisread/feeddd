import type {
  Article,
  ArticleFilter,
  Feed,
  FeedFormat,
  FilterRule,
  Folder,
  Highlight,
  ReaderBlock,
  ReaderPrefs,
  StarterFeed,
  StoreSnapshot,
} from "./types.ts";

export interface ParsedFeed {
  format: FeedFormat;
  title: string;
  siteUrl: string;
  description?: string;
  iconUrl?: string;
  language?: string;
  articles: Array<{
    externalId: string;
    url: string;
    title: string;
    author?: string;
    summary: string;
    contentHtml?: string;
    blocks: ReaderBlock[];
    coverImageUrl?: string;
    publishedAt: number;
    readTimeMinutes: number;
    tags?: string[];
  }>;
}

export interface DiscoveredFeed {
  url: string;
  title?: string;
  format?: FeedFormat;
}

export interface RefreshFeedResult {
  feedId: string;
  status: "updated" | "not_modified" | "error";
  addedCount: number;
  error?: string;
}

export interface RefreshSummary {
  startedAt: number;
  finishedAt: number;
  results: RefreshFeedResult[];
  totalAdded: number;
  errorCount: number;
}

export interface OpmlImportResult {
  foldersAdded: number;
  feedsAdded: number;
  feedsSkipped: number;
  errors: string[];
}

export interface FullTextResult {
  articleId: string;
  url: string;
  blocks: ReaderBlock[];
  fetchedAt: number;
  title?: string;
}

export interface HttpFetchResponse {
  status: number;
  url: string;
  headers: Record<string, string>;
  body: string;
}

export interface HttpFetcher {
  get(url: string, headers?: Record<string, string>): Promise<HttpFetchResponse>;
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type StoreListener = (snapshot: StoreSnapshot) => void;

export interface UnreadCounts {
  total: number;
  byFeed: Record<string, number>;
  byFolder: Record<string, number>;
}

export interface FeedddStore {
  getSnapshot(): StoreSnapshot;
  subscribe(listener: StoreListener): () => void;
  init(options?: { starterPack?: StarterFeed[] }): Promise<void>;

  // Queries
  queryArticles(filter?: ArticleFilter): Article[];
  getFilteredArticles?(filter?: ArticleFilter): Article[];
  getArticle(id: string): Article | undefined;
  getFeed(id: string): Feed | undefined;
  getFeedById?(id: string): Feed | undefined;
  getUnreadCount(scope?: { feedId?: string; folderId?: string | null }): number;
  getUnreadCounts?(): UnreadCounts;
  flushPersist?(): Promise<void>;
  getHighlightsForArticle(articleId: string): Highlight[];
  search(query: string, limit?: number): Article[];

  // Reading state
  markRead(articleId: string, read?: boolean): Promise<void>;
  markAllRead(scope?: { feedId?: string; folderId?: string | null; view?: string }): Promise<number>;
  toggleStar(articleId: string): Promise<boolean>;
  toggleReadLater(articleId: string): Promise<boolean>;

  // Full text
  fetchFullText(articleId: string): Promise<FullTextResult>;

  // Highlights
  addHighlight(input: {
    articleId: string;
    blockId?: string;
    quote: string;
    note?: string;
    color?: Highlight["color"];
  }): Promise<Highlight>;
  updateHighlight(id: string, patch: { note?: string; color?: Highlight["color"] }): Promise<void>;
  removeHighlight(id: string): Promise<void>;

  // Feeds & folders
  addFeed(input: { url: string; folderId?: string | null; title?: string }): Promise<Feed>;
  updateFeed(
    id: string,
    patch: Partial<Pick<Feed, "title" | "folderId" | "muted" | "autoFullText">>,
  ): Promise<void>;
  removeFeed(id: string): Promise<void>;
  addFolder(name: string): Promise<Folder>;
  renameFolder(id: string, name: string): Promise<void>;
  removeFolder(id: string): Promise<void>;

  // Refresh & discovery
  discoverFeeds(siteUrl: string): Promise<DiscoveredFeed[]>;
  refreshFeed(feedId: string): Promise<RefreshFeedResult>;
  refreshAll(): Promise<RefreshSummary>;

  // OPML
  importOpml(xml: string): Promise<OpmlImportResult>;
  exportOpml(): string;

  // Rules
  addRule(input: Omit<FilterRule, "id" | "createdAt">): Promise<FilterRule>;
  updateRule(id: string, patch: Partial<Omit<FilterRule, "id" | "createdAt">>): Promise<void>;
  removeRule(id: string): Promise<void>;

  // Preferences
  updatePrefs(patch: Partial<ReaderPrefs>): Promise<ReaderPrefs>;
}
