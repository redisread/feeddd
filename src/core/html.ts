import type { ReaderBlock } from "./types.ts";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  copy: "©",
  reg: "®",
  trade: "™",
  middot: "·",
  bull: "•",
  laquo: "«",
  raquo: "»",
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

export function normalizeWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

export function stripHtml(input: string): string {
  const withoutNoise = input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const withBreaks = withoutNoise.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/blockquote)\b[^>]*>/gi, " ");
  return normalizeWhitespace(decodeEntities(withBreaks.replace(/<[^>]+>/g, " ")));
}

export function resolveUrl(raw: string | undefined, baseUrl?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = decodeEntities(raw).trim();
  if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!baseUrl) return trimmed;
  try {
    return new URL(trimmed, baseUrl).href;
  } catch {
    return trimmed;
  }
}

export function getAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`, "i");
  const match = re.exec(attrs);
  if (!match) return undefined;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

/**
 * Extracts main readable HTML from a full web page.
 * Prefers `<article>` or `<main>` when present; falls back to `<body>`.
 */
export function extractMainContent(html: string): { title?: string; html: string } {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? normalizeWhitespace(decodeEntities(titleMatch[1].replace(/<[^>]+>/g, ""))) : undefined;

  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, "");

  const articleMatch = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(cleaned);
  if (articleMatch && stripHtml(articleMatch[1]).length >= 120) {
    return { title, html: articleMatch[1] };
  }
  const mainMatch = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(cleaned);
  if (mainMatch && stripHtml(mainMatch[1]).length >= 120) {
    return { title, html: mainMatch[1] };
  }
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(cleaned);
  return { title, html: bodyMatch ? bodyMatch[1] : cleaned };
}

export function extractFirstImageUrl(html: string | undefined, baseUrl?: string): string | undefined {
  if (!html) return undefined;
  const match = /<img\b([^>]*)>/i.exec(html);
  if (!match) return undefined;
  const src = getAttr(match[1], "src") ?? getAttr(match[1], "data-src");
  return resolveUrl(src, baseUrl);
}

/**
 * Converts article HTML into clean, structured ReaderBlock items.
 * Zero DOM dependencies — runs identically on QuickJS (iOS/Android/macOS), Web, and Node.
 */
export function htmlToReaderBlocks(html: string, baseUrl?: string): ReaderBlock[] {
  const blocks: ReaderBlock[] = [];
  let seq = 0;
  const nextId = () => `b${++seq}`;

  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, "");

  const tokenRe =
    /<(h[1-6]|pre|blockquote|ul|ol|p|figure|hr)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?|<img\b([^>]*)\/?\s*>/gi;

  for (const match of cleaned.matchAll(tokenRe)) {
    const tag = match[1]?.toLowerCase();
    const attrs = match[2] ?? "";
    const inner = match[3] ?? "";

    if (!tag && match[4] !== undefined) {
      const url = resolveUrl(getAttr(match[4], "src") ?? getAttr(match[4], "data-src"), baseUrl);
      if (url) {
        blocks.push({
          id: nextId(),
          type: "image",
          url,
          alt: getAttr(match[4], "alt") || undefined,
        });
      }
      continue;
    }

    if (tag === "hr") {
      blocks.push({ id: nextId(), type: "divider" });
      continue;
    }

    if (tag && tag.startsWith("h")) {
      const level = Number.parseInt(tag[1], 10) as 1 | 2 | 3 | 4 | 5 | 6;
      const text = stripHtml(inner);
      if (text) blocks.push({ id: nextId(), type: "heading", level, text });
      continue;
    }

    if (tag === "pre") {
      const codeMatch = /<code\b([^>]*)>([\s\S]*?)<\/code>/i.exec(inner);
      const classAttr = codeMatch ? getAttr(codeMatch[1], "class") : getAttr(attrs, "class");
      const langMatch = classAttr ? /(?:language|lang)-([a-z0-9_+-]+)/i.exec(classAttr) : null;
      const rawCode = codeMatch ? codeMatch[2] : inner;
      const code = decodeEntities(rawCode.replace(/<[^>]+>/g, "")).replace(/^\n+|\n+$/g, "");
      if (code) {
        blocks.push({
          id: nextId(),
          type: "code",
          code,
          language: langMatch?.[1],
        });
      }
      continue;
    }

    if (tag === "blockquote") {
      const text = stripHtml(inner);
      if (text) blocks.push({ id: nextId(), type: "blockquote", text });
      continue;
    }

    if (tag === "ul" || tag === "ol") {
      const items = [...inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
        .map((item) => stripHtml(item[1]))
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({ id: nextId(), type: "list", ordered: tag === "ol", items });
      }
      continue;
    }

    if (tag === "figure") {
      const imgMatch = /<img\b([^>]*)>/i.exec(inner);
      const capMatch = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(inner);
      if (imgMatch) {
        const url = resolveUrl(
          getAttr(imgMatch[1], "src") ?? getAttr(imgMatch[1], "data-src"),
          baseUrl,
        );
        if (url) {
          blocks.push({
            id: nextId(),
            type: "image",
            url,
            alt: getAttr(imgMatch[1], "alt") || undefined,
            caption: capMatch ? stripHtml(capMatch[1]) || undefined : undefined,
          });
        }
      }
      continue;
    }

    if (tag === "p") {
      const imgMatches = [...inner.matchAll(/<img\b([^>]*)>/gi)];
      const text = stripHtml(inner);
      if (text) {
        blocks.push({ id: nextId(), type: "paragraph", text, html: inner.trim() });
      }
      for (const img of imgMatches) {
        const url = resolveUrl(getAttr(img[1], "src") ?? getAttr(img[1], "data-src"), baseUrl);
        if (url) {
          blocks.push({
            id: nextId(),
            type: "image",
            url,
            alt: getAttr(img[1], "alt") || undefined,
          });
        }
      }
    }
  }

  // Fallback for plain-text or tagless HTML snippets.
  if (blocks.length === 0) {
    const plain = stripHtml(cleaned);
    if (plain) {
      for (const part of plain.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
        blocks.push({ id: nextId(), type: "paragraph", text: part });
      }
    }
  }

  return blocks;
}

export function summarizeBlocks(blocks: ReaderBlock[], maxLength = 180): string {
  for (const block of blocks) {
    if (block.type === "paragraph" || block.type === "blockquote") {
      const text = normalizeWhitespace(block.text);
      if (!text) continue;
      if (text.length <= maxLength) return text;
      return `${text.slice(0, maxLength - 1).trimEnd()}…`;
    }
  }
  return "";
}

export function estimateReadTimeMinutes(blocks: ReaderBlock[]): number {
  let words = 0;
  let cjkChars = 0;
  for (const block of blocks) {
    let text = "";
    if (block.type === "heading" || block.type === "paragraph" || block.type === "blockquote") {
      text = block.text;
    } else if (block.type === "list") {
      text = block.items.join(" ");
    } else if (block.type === "code") {
      text = block.code;
    }
    if (!text) continue;
    const cjk = text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
    cjkChars += cjk ? cjk.length : 0;
    const nonCjk = text.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ").trim();
    if (nonCjk) words += nonCjk.split(/\s+/).length;
  }
  const minutes = words / 220 + cjkChars / 400;
  return Math.max(1, Math.round(minutes));
}
