import { decodeEntities } from "./html.ts";

export interface XmlNode {
  tag: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of raw.matchAll(attrRe)) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/**
 * Lightweight pure-JS XML parser for RSS/Atom/OPML.
 * Handles CDATA sections, XML comments, declarations, namespaces, and self-closing tags.
 */
export function parseXml(source: string): XmlNode {
  const root: XmlNode = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack: XmlNode[] = [root];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      const tail = source.slice(i);
      if (tail) stack[stack.length - 1].text += decodeEntities(tail);
      break;
    }

    if (lt > i) {
      const chunk = source.slice(i, lt);
      if (chunk) stack[stack.length - 1].text += decodeEntities(chunk);
    }

    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    if (source.startsWith("<![CDATA[", lt)) {
      const end = source.indexOf("]]>", lt + 9);
      const data = end === -1 ? source.slice(lt + 9) : source.slice(lt + 9, end);
      stack[stack.length - 1].text += data;
      i = end === -1 ? len : end + 3;
      continue;
    }

    if (source.startsWith("<?", lt)) {
      const end = source.indexOf("?>", lt + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }

    if (source.startsWith("<!", lt)) {
      const end = source.indexOf(">", lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    const gt = source.indexOf(">", lt + 1);
    if (gt === -1) break;

    const rawTag = source.slice(lt + 1, gt).trim();
    i = gt + 1;
    if (!rawTag) continue;

    if (rawTag.startsWith("/")) {
      const closeName = rawTag.slice(1).trim().toLowerCase();
      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === closeName) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    const selfClosing = rawTag.endsWith("/");
    const content = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const spaceIdx = content.search(/\s/);
    const tag = (spaceIdx === -1 ? content : content.slice(0, spaceIdx)).toLowerCase();
    const attrStr = spaceIdx === -1 ? "" : content.slice(spaceIdx + 1);
    const node: XmlNode = {
      tag,
      attrs: attrStr ? parseAttributes(attrStr) : {},
      children: [],
      text: "",
    };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }

  return root;
}

export function findChild(node: XmlNode | undefined, ...tags: string[]): XmlNode | undefined {
  if (!node) return undefined;
  const targets = new Set(tags.map((t) => t.toLowerCase()));
  return node.children.find((child) => targets.has(child.tag));
}

export function findChildren(node: XmlNode | undefined, ...tags: string[]): XmlNode[] {
  if (!node) return [];
  const targets = new Set(tags.map((t) => t.toLowerCase()));
  return node.children.filter((child) => targets.has(child.tag));
}

export function childText(node: XmlNode | undefined, ...tags: string[]): string | undefined {
  const child = findChild(node, ...tags);
  const text = child?.text.trim();
  return text ? text : undefined;
}
