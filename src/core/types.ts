/**
 * Core domain models for feeddd.
 * Shared across the parsing/storage engine (PR #2) and all NSH UI targets (PR #3).
 */

export type ReadingMode = "inbox" | "river";

export type ReaderTheme = "paper" | "sepia" | "ink" | "oled";

export type ReaderFontFamily = "sans" | "serif" | "mono";

export type SmartView =
  | "today"
  | "unread"
  | "starred"
  | "read_later"
  | "highlights"
  | "all";

export type FeedFormat = "rss" | "atom" | "jsonfeed";

export type FeedHealth = "ok" | "stale" | "error";

export type FeedSortOrder = "newest" | "oldest";

export type FilterRuleAction = "mute" | "highlight" | "star";

export type FilterRuleTarget = "title" | "content" | "author" | "any";

export interface Folder {
  id: string;
  name: string;
  order: number;
  createdAt: number;
  collapsed?: boolean;
}

export interface Feed {
  id: string;
  url: string;
  siteUrl: string;
  title: string;
  description?: string;
  iconUrl?: string;
  folderId: string | null;
  format: FeedFormat;
  language?: string;
  /** HTTP conditional request validators for bandwidth-light refreshes. */
  etag?: string;
  lastModified?: string;
  lastFetchedAt?: number;
  lastPublishedAt?: number;
  health: FeedHealth;
  lastError?: string;
  errorCount: number;
  muted?: boolean;
  /** When true, opening an article automatically fetches full text. */
  autoFullText?: boolean;
  createdAt: number;
}

export type ReaderBlock =
  | { id: string; type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
  | { id: string; type: "paragraph"; text: string; html?: string }
  | { id: string; type: "blockquote"; text: string }
  | { id: string; type: "code"; code: string; language?: string }
  | { id: string; type: "list"; ordered: boolean; items: string[] }
  | { id: string; type: "image"; url: string; alt?: string; caption?: string }
  | { id: string; type: "divider" };

export interface Article {
  id: string;
  feedId: string;
  /** Stable GUID/id from the feed (or normalized link fallback). */
  externalId: string;
  url: string;
  title: string;
  author?: string;
  summary: string;
  /** Raw feed HTML/text snippet kept for re-extraction or search. */
  contentHtml?: string;
  /** Structured blocks extracted from feed content or full-text fetch. */
  blocks: ReaderBlock[];
  fullTextBlocks?: ReaderBlock[];
  fullTextFetchedAt?: number;
  coverImageUrl?: string;
  publishedAt: number;
  fetchedAt: number;
  readTimeMinutes: number;
  isRead: boolean;
  readAt?: number;
  isStarred: boolean;
  isReadLater: boolean;
  /** Derived or cached rule flags applied when indexing/filtering. */
  isMuted?: boolean;
  isHighlightedByRule?: boolean;
  tags?: string[];
}

export interface Highlight {
  id: string;
  articleId: string;
  feedId: string;
  /** Optional ReaderBlock.id this highlight anchors to. */
  blockId?: string;
  quote: string;
  note?: string;
  color: "yellow" | "teal" | "coral" | "slate";
  createdAt: number;
  updatedAt: number;
}

export interface FilterRule {
  id: string;
  name: string;
  pattern: string;
  isRegex: boolean;
  action: FilterRuleAction;
  target: FilterRuleTarget;
  /** Scope to a single feed or folder; omit for global rule. */
  feedId?: string;
  folderId?: string;
  enabled: boolean;
  createdAt: number;
}

export interface ReaderPrefs {
  mode: ReadingMode;
  theme: ReaderTheme;
  fontFamily: ReaderFontFamily;
  /** Base body font size in px/pt (e.g., 15–22). */
  fontSize: number;
  /** Unitless line height multiplier (e.g., 1.45–1.9). */
  lineHeight: number;
  /** Reading column max width in px (e.g., 600–860). */
  contentWidth: number;
  sortOrder: FeedSortOrder;
  showImages: boolean;
  showReadTime: boolean;
  /** In River mode, auto-mark articles read once scrolled past. */
  autoMarkReadOnScroll: boolean;
  /** In Inbox mode, mark read when advancing to the next article. */
  autoMarkReadOnOpen: boolean;
  /** Optional Web CORS proxy base URL (e.g. Cloudflare Worker `/api/fetch`). */
  webProxyUrl?: string;
}

export interface StarterFeed {
  url: string;
  siteUrl: string;
  title: string;
  folderName: string;
  description?: string;
  language?: string;
  format?: FeedFormat;
}

export interface ArticleFilter {
  view?: SmartView;
  folderId?: string | null;
  feedId?: string | null;
  query?: string;
  unreadOnly?: boolean;
  includeMuted?: boolean;
  sortOrder?: FeedSortOrder;
  limit?: number;
}

export interface FeedStats {
  feedId: string;
  unreadCount: number;
  totalCount: number;
}

export interface FolderStats {
  folderId: string;
  unreadCount: number;
  totalCount: number;
}

export interface StoreSnapshot {
  version: number;
  feeds: Feed[];
  folders: Folder[];
  articles: Article[];
  highlights: Highlight[];
  rules: FilterRule[];
  prefs: ReaderPrefs;
  lastRefreshAt?: number;
  isRefreshing: boolean;
}
