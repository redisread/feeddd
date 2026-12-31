import type { Article, Feed, FilterRule } from "./types.ts";

export interface RuleEvaluation {
  muted: boolean;
  highlighted: boolean;
  shouldStar: boolean;
}

function compileMatcher(rule: FilterRule): ((text: string) => boolean) | null {
  const pattern = rule.pattern.trim();
  if (!pattern) return null;
  if (!rule.isRegex) {
    const needle = pattern.toLowerCase();
    return (text: string) => text.toLowerCase().includes(needle);
  }
  try {
    const re = new RegExp(pattern, "i");
    return (text: string) => re.test(text);
  } catch {
    return null;
  }
}

function extractTargetText(article: Article, target: FilterRule["target"]): string {
  if (target === "title") return article.title;
  if (target === "author") return article.author ?? "";
  if (target === "content") {
    return [article.summary, ...(article.tags ?? [])].join("\n");
  }
  return [article.title, article.author ?? "", article.summary, ...(article.tags ?? [])].join("\n");
}

export function evaluateRules(
  article: Article,
  feed: Feed | undefined,
  rules: FilterRule[],
): RuleEvaluation {
  let muted = Boolean(feed?.muted);
  let highlighted = false;
  let shouldStar = false;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.feedId && rule.feedId !== article.feedId) continue;
    if (rule.folderId && (!feed || rule.folderId !== feed.folderId)) continue;
    const match = compileMatcher(rule);
    if (!match) continue;
    const text = extractTargetText(article, rule.target);
    if (!match(text)) continue;

    if (rule.action === "mute") muted = true;
    else if (rule.action === "highlight") highlighted = true;
    else if (rule.action === "star") shouldStar = true;
  }

  return { muted, highlighted, shouldStar };
}
