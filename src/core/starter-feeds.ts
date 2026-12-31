import type { StarterFeed } from "./types.ts";

/**
 * Curated Starter Pack injected on first launch when the local store has no feeds yet.
 * Replace or extend this list with the verified Starter Pack curated in #proj-feeddd:#1.
 */
export const STARTER_FEEDS: StarterFeed[] = [
  {
    url: "https://simonwillison.net/atom/everything/",
    siteUrl: "https://simonwillison.net/",
    title: "Simon Willison's Weblog",
    folderName: "AI & Engineering",
    description: "Practical AI engineering, Python, Datasette, and web development notes.",
    language: "en",
    format: "atom",
  },
  {
    url: "https://overreacted.io/rss.xml",
    siteUrl: "https://overreacted.io/",
    title: "overreacted",
    folderName: "AI & Engineering",
    description: "Dan Abramov's personal blog on React and software engineering.",
    language: "en",
    format: "rss",
  },
  {
    url: "https://jvns.ca/atom.xml",
    siteUrl: "https://jvns.ca/",
    title: "Julia Evans",
    folderName: "AI & Engineering",
    description: "Clear, approachable writing on Linux, networking, git, and debugging.",
    language: "en",
    format: "atom",
  },
  {
    url: "https://daringfireball.net/feeds/main",
    siteUrl: "https://daringfireball.net/",
    title: "Daring Fireball",
    folderName: "Tech & Design",
    description: "John Gruber on Apple, software design, and the web.",
    language: "en",
    format: "atom",
  },
  {
    url: "https://www.theverge.com/rss/index.xml",
    siteUrl: "https://www.theverge.com/",
    title: "The Verge",
    folderName: "Tech & Design",
    description: "Technology news, product reviews, and digital culture.",
    language: "en",
    format: "atom",
  },
  {
    url: "https://www.ruanyifeng.com/blog/atom.xml",
    siteUrl: "https://www.ruanyifeng.com/blog/",
    title: "阮一峰的网络日志",
    folderName: "中文精选",
    description: "科技爱好者周刊与技术随笔。",
    language: "zh",
    format: "atom",
  },
  {
    url: "https://sspai.com/feed",
    siteUrl: "https://sspai.com/",
    title: "少数派",
    folderName: "中文精选",
    description: "高效工作、数字生活与软件推荐。",
    language: "zh",
    format: "rss",
  },
  {
    url: "https://hnrss.org/frontpage",
    siteUrl: "https://news.ycombinator.com/",
    title: "Hacker News Frontpage",
    folderName: "Tech & Design",
    description: "Front page stories from Hacker News.",
    language: "en",
    format: "rss",
  },
];
