import type { DiscoveredFeed, ParsedFeed } from "./contracts.ts";
import {
  estimateReadTimeMinutes,
  extractFirstImageUrl,
  getAttr,
  htmlToReaderBlocks,
  normalizeWhitespace,
  resolveUrl,
  stripHtml,
  summarizeBlocks,
} from "./html.ts";
import type { FeedFormat } from "./types.ts";
import { childText, findChild, findChildren, parseXml, type XmlNode } from "./xml.ts";

function parseDateMs(raw: string | undefined, fallbackMs: number): number {
  if (!raw) return fallbackMs;
  const parsed = Date.parse(raw.trim());
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

function originFromUrl(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

function parseJsonFeed(raw: string, feedUrl: string, fallbackNow: number): ParsedFeed {
  const data = JSON.parse(raw) as Record<string, unknown>;
  const siteUrl =
    resolveUrl(typeof data.home_page_url === "string" ? data.home_page_url : undefined, feedUrl) ??
    originFromUrl(feedUrl);
  const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : siteUrl;
  const description = typeof data.description === "string" ? data.description.trim() : undefined;
  const iconUrl = resolveUrl(
    typeof data.icon === "string"
      ? data.icon
      : typeof data.favicon === "string"
        ? data.favicon
        : undefined,
    siteUrl,
  );
  const language = typeof data.language === "string" ? data.language.trim() : undefined;

  const items = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
  const articles = items.map((item, idx) => {
    const url =
      resolveUrl(typeof item.url === "string" ? item.url : undefined, siteUrl) ??
      resolveUrl(typeof item.external_url === "string" ? item.external_url : undefined, siteUrl) ??
      `${feedUrl}#item-${idx}`;
    const externalId =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : typeof item.id === "number"
          ? String(item.id)
          : url;
    const contentHtml =
      typeof item.content_html === "string"
        ? item.content_html
        : typeof item.content_text === "string"
          ? item.content_text
              .split(/\n{2,}/)
              .map((p) => `<p>${p.trim()}</p>`)
              .join("\n")
          : undefined;
    const blocks = contentHtml ? htmlToReaderBlocks(contentHtml, url) : [];
    const rawSummary =
      typeof item.summary === "string" && item.summary.trim()
        ? stripHtml(item.summary)
        : summarizeBlocks(blocks);
    const authors = Array.isArray(item.authors)
      ? (item.authors as Array<Record<string, unknown>>)
      : [];
    const author =
      typeof authors[0]?.name === "string"
        ? authors[0].name.trim()
        : typeof (item.author as Record<string, unknown> | undefined)?.name === "string"
          ? ((item.author as Record<string, unknown>).name as string).trim()
          : undefined;
    const coverImageUrl =
      resolveUrl(
        typeof item.image === "string"
          ? item.image
          : typeof item.banner_image === "string"
            ? item.banner_image
            : undefined,
        url,
      ) ?? extractFirstImageUrl(contentHtml, url);
    const tags = Array.isArray(item.tags)
      ? item.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      : undefined;

    return {
      externalId,
      url,
      title:
        typeof item.title === "string" && item.title.trim()
          ? stripHtml(item.title)
          : rawSummary.slice(0, 80) || "Untitled",
      author,
      summary: rawSummary,
      contentHtml,
      blocks,
      coverImageUrl,
      publishedAt: parseDateMs(
        typeof item.date_published === "string"
          ? item.date_published
          : typeof item.date_modified === "string"
            ? item.date_modified
            : undefined,
        fallbackNow,
      ),
      readTimeMinutes: estimateReadTimeMinutes(blocks),
      tags: tags && tags.length > 0 ? tags : undefined,
    };
  });

  return {
    format: "jsonfeed",
    title,
    siteUrl,
    description,
    iconUrl,
    language,
    articles,
  };
}

function pickAtomLink(node: XmlNode | undefined, baseUrl?: string): string | undefined {
  const links = findChildren(node, "link", "atom:link");
  if (links.length === 0) return undefined;
  const alternate = links.find(
    (link) =>
      (!link.attrs.rel || link.attrs.rel === "alternate") &&
      (!link.attrs.type || link.attrs.type.includes("html")),
  );
  const chosen = alternate ?? links.find((link) => link.attrs.rel === "alternate") ?? links[0];
  return resolveUrl(chosen.attrs.href || chosen.text, baseUrl);
}

function pickMediaImage(item: XmlNode, baseUrl?: string): string | undefined {
  const media =
    findChild(item, "media:content", "media:thumbnail") ??
    findChildren(item, "enclosure").find((enc) => enc.attrs.type?.startsWith("image/"));
  if (media?.attrs.url) {
    return resolveUrl(media.attrs.url, baseUrl);
  }
  return undefined;
}

function parseRss(rssNode: XmlNode, feedUrl: string, fallbackNow: number): ParsedFeed {
  const channel = findChild(rssNode, "channel") ?? rssNode;
  const siteUrl =
    resolveUrl(childText(channel, "link") ?? pickAtomLink(channel, feedUrl), feedUrl) ??
    originFromUrl(feedUrl);
  const title = stripHtml(childText(channel, "title") ?? siteUrl);
  const descriptionRaw = childText(channel, "description");
  const description = descriptionRaw ? stripHtml(descriptionRaw) : undefined;
  const imageNode = findChild(channel, "image");
  const iconUrl = resolveUrl(childText(imageNode, "url"), siteUrl);
  const language = childText(channel, "language");

  const items = findChildren(channel, "item");
  const articles = items.map((item, idx) => {
    const link = resolveUrl(childText(item, "link") ?? pickAtomLink(item, siteUrl), siteUrl);
    const url = link ?? `${feedUrl}#item-${idx}`;
    const guid = childText(item, "guid");
    const externalId = guid ?? url;
    const rawContent =
      childText(item, "content:encoded") ??
      childText(item, "content") ??
      childText(item, "description");
    const blocks = rawContent ? htmlToReaderBlocks(rawContent, url) : [];
    const summaryRaw = childText(item, "description");
    const summary = summaryRaw ? stripHtml(summaryRaw).slice(0, 260) : summarizeBlocks(blocks);
    const author = childText(item, "dc:creator") ?? childText(item, "author");
    const coverImageUrl = pickMediaImage(item, url) ?? extractFirstImageUrl(rawContent, url);
    const tags = findChildren(item, "category")
      .map((cat) => stripHtml(cat.text))
      .filter(Boolean);

    return {
      externalId,
      url,
      title: stripHtml(childText(item, "title") ?? "") || summary.slice(0, 80) || "Untitled",
      author: author ? normalizeWhitespace(author) : undefined,
      summary,
      contentHtml: rawContent,
      blocks,
      coverImageUrl,
      publishedAt: parseDateMs(
        childText(item, "pubdate") ?? childText(item, "dc:date") ?? childText(item, "updated"),
        fallbackNow,
      ),
      readTimeMinutes: estimateReadTimeMinutes(blocks),
      tags: tags.length > 0 ? tags : undefined,
    };
  });

  return {
    format: "rss",
    title: title || siteUrl,
    siteUrl,
    description,
    iconUrl,
    language,
    articles,
  };
}

function parseAtom(feedNode: XmlNode, feedUrl: string, fallbackNow: number): ParsedFeed {
  const siteUrl = pickAtomLink(feedNode, feedUrl) ?? originFromUrl(feedUrl);
  const title = stripHtml(childText(feedNode, "title") ?? siteUrl);
  const descriptionRaw = childText(feedNode, "subtitle");
  const description = descriptionRaw ? stripHtml(descriptionRaw) : undefined;
  const iconUrl = resolveUrl(childText(feedNode, "icon") ?? childText(feedNode, "logo"), siteUrl);
  const language = feedNode.attrs["xml:lang"];

  const entries = findChildren(feedNode, "entry");
  const articles = entries.map((entry, idx) => {
    const url = pickAtomLink(entry, siteUrl) ?? `${feedUrl}#entry-${idx}`;
    const externalId = childText(entry, "id") ?? url;
    const rawContent = childText(entry, "content") ?? childText(entry, "summary");
    const blocks = rawContent ? htmlToReaderBlocks(rawContent, url) : [];
    const summaryRaw = childText(entry, "summary");
    const summary = summaryRaw ? stripHtml(summaryRaw).slice(0, 260) : summarizeBlocks(blocks);
    const authorNode = findChild(entry, "author");
    const author = childText(authorNode, "name") ?? childText(entry, "dc:creator");
    const coverImageUrl = pickMediaImage(entry, url) ?? extractFirstImageUrl(rawContent, url);
    const tags = findChildren(entry, "category")
      .map((cat) => (cat.attrs.label || cat.attrs.term || stripHtml(cat.text)).trim())
      .filter(Boolean);

    return {
      externalId,
      url,
      title: stripHtml(childText(entry, "title") ?? "") || summary.slice(0, 80) || "Untitled",
      author: author ? normalizeWhitespace(author) : undefined,
      summary,
      contentHtml: rawContent,
      blocks,
      coverImageUrl,
      publishedAt: parseDateMs(
        childText(entry, "published") ?? childText(entry, "updated"),
        fallbackNow,
      ),
      readTimeMinutes: estimateReadTimeMinutes(blocks),
      tags: tags.length > 0 ? tags : undefined,
    };
  });

  return {
    format: "atom",
    title: title || siteUrl,
    siteUrl,
    description,
    iconUrl,
    language,
    articles,
  };
}

/**
 * Parses RSS 2.0, RSS 1.0/RDF, Atom 1.0, or JSON Feed 1.1 into a unified ParsedFeed.
 */
export function parseFeed(raw: string, feedUrl: string, nowMs: number = Date.now()): ParsedFeed {
  const trimmed = raw.trim().replace(/^\uFEFF/, "");
  if (!trimmed) {
    throw new Error("Feed response is empty");
  }

  if (trimmed.startsWith("{")) {
    return parseJsonFeed(trimmed, feedUrl, nowMs);
  }

  const root = parseXml(trimmed);
  const rss = findChild(root, "rss");
  if (rss) return parseRss(rss, feedUrl, nowMs);

  const rdf = findChild(root, "rdf:rdf");
  if (rdf) return parseRss(rdf, feedUrl, nowMs);

  const atom = findChild(root, "feed");
  if (atom) return parseAtom(atom, feedUrl, nowMs);

  const channel = findChild(root, "channel");
  if (channel) return parseRss(root, feedUrl, nowMs);

  throw new Error("Unsupported feed format: expected RSS, Atom, or JSON Feed");
}

function detectFeedFormat(typeAttr: string | undefined): FeedFormat | undefined {
  if (!typeAttr) return undefined;
  const lower = typeAttr.toLowerCase();
  if (lower.includes("atom")) return "atom";
  if (lower.includes("rss")) return "rss";
  if (lower.includes("json")) return "jsonfeed";
  return undefined;
}

/**
 * Discovers RSS/Atom/JSON Feed links advertised in an HTML page's `<link rel="alternate">`.
 */
export function discoverFeeds(html: string, siteUrl: string): DiscoveredFeed[] {
  const seen = new Set<string>();
  const discovered: DiscoveredFeed[] = [];

  for (const match of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = match[1];
    const rel = getAttr(attrs, "rel")?.toLowerCase() ?? "";
    if (!rel.split(/\s+/).includes("alternate")) continue;
    const format = detectFeedFormat(getAttr(attrs, "type"));
    if (!format) continue;
    const href = resolveUrl(getAttr(attrs, "href"), siteUrl);
    if (!href || seen.has(href)) continue;
    seen.add(href);
    discovered.push({
      url: href,
      title: getAttr(attrs, "title") || undefined,
      format,
    });
  }

  return discovered;
}
