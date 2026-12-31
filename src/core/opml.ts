import type { Feed, Folder } from "./types.ts";
import { findChild, findChildren, parseXml, type XmlNode } from "./xml.ts";

export interface OpmlOutlineFeed {
  url: string;
  title: string;
  siteUrl: string;
  folderName?: string;
}

export interface ParsedOpml {
  title?: string;
  feeds: OpmlOutlineFeed[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function walkOutline(node: XmlNode, folderName: string | undefined, out: OpmlOutlineFeed[]): void {
  const xmlUrl = node.attrs.xmlurl?.trim();
  const title = (node.attrs.title || node.attrs.text || "").trim();

  if (xmlUrl) {
    out.push({
      url: xmlUrl,
      title: title || xmlUrl,
      siteUrl: (node.attrs.htmlurl || xmlUrl).trim(),
      folderName,
    });
    return;
  }

  const nextFolder = title || folderName;
  for (const child of findChildren(node, "outline")) {
    walkOutline(child, nextFolder, out);
  }
}

export function parseOpml(xml: string): ParsedOpml {
  const root = parseXml(xml.trim().replace(/^\uFEFF/, ""));
  const opml = findChild(root, "opml");
  if (!opml) throw new Error("Invalid OPML document: missing <opml> root");
  const head = findChild(opml, "head");
  const titleNode = findChild(head, "title");
  const body = findChild(opml, "body");
  if (!body) throw new Error("Invalid OPML document: missing <body>");

  const feeds: OpmlOutlineFeed[] = [];
  for (const outline of findChildren(body, "outline")) {
    walkOutline(outline, undefined, feeds);
  }
  return {
    title: titleNode?.text.trim() || undefined,
    feeds,
  };
}

export function exportOpml(folders: Folder[], feeds: Feed[], title = "feeddd subscriptions"): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    "  <head>",
    `    <title>${escapeXml(title)}</title>`,
    `    <dateCreated>${new Date().toUTCString()}</dateCreated>`,
    "  </head>",
    "  <body>",
  ];

  const feedLine = (feed: Feed, indent: string) =>
    `${indent}<outline type="${escapeXml(feed.format)}" text="${escapeXml(feed.title)}" title="${escapeXml(feed.title)}" xmlUrl="${escapeXml(feed.url)}" htmlUrl="${escapeXml(feed.siteUrl)}"/>`;

  const sortedFolders = [...folders].sort((a, b) => a.order - b.order);
  const byFolder = new Map<string, Feed[]>();
  const rootFeeds: Feed[] = [];

  for (const feed of feeds) {
    if (feed.folderId && sortedFolders.some((f) => f.id === feed.folderId)) {
      const list = byFolder.get(feed.folderId) ?? [];
      list.push(feed);
      byFolder.set(feed.folderId, list);
    } else {
      rootFeeds.push(feed);
    }
  }

  for (const folder of sortedFolders) {
    const group = byFolder.get(folder.id);
    if (!group || group.length === 0) continue;
    lines.push(`    <outline text="${escapeXml(folder.name)}" title="${escapeXml(folder.name)}">`);
    for (const feed of group) {
      lines.push(feedLine(feed, "      "));
    }
    lines.push("    </outline>");
  }

  for (const feed of rootFeeds) {
    lines.push(feedLine(feed, "    "));
  }

  lines.push("  </body>", "</opml>");
  return `${lines.join("\n")}\n`;
}
