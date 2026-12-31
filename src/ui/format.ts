import { platform } from "nsh";
import type { Highlight, ReaderFontFamily } from "../core/index.ts";

export const isIOS = platform.os === "ios";
export const isAndroid = platform.os === "android";
export const isWeb = platform.os === "web";
export const isMacOS = platform.os === "macos";
export const isMobileOS = isIOS || isAndroid;

export const FONT_FAMILIES: Record<ReaderFontFamily, string> = {
  sans: '"SF Pro Text", "PingFang SC", "Helvetica Neue", system-ui, sans-serif',
  serif: '"New York", "Georgia", "Songti SC", "STSong", "Noto Serif CJK SC", serif',
  mono: '"SF Mono", "JetBrains Mono", "Menlo", monospace',
};

export const FONT_LABELS: Record<ReaderFontFamily, string> = {
  sans: "无衬线",
  serif: "衬线",
  mono: "等宽",
};

export const HIGHLIGHT_COLORS: Record<
  Highlight["color"],
  { label: string; bg: string; border: string; dot: string }
> = {
  yellow: { label: "琥珀", bg: "rgba(250, 204, 21, 0.22)", border: "#eab308", dot: "#eab308" },
  teal: { label: "青瓷", bg: "rgba(20, 184, 166, 0.20)", border: "#0f766e", dot: "#0f766e" },
  coral: { label: "珊瑚", bg: "rgba(248, 113, 113, 0.20)", border: "#dc2626", dot: "#dc2626" },
  slate: { label: "青灰", bg: "rgba(148, 163, 184, 0.24)", border: "#64748b", dot: "#64748b" },
};

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffMs = now - timestamp;
  if (diffMs < 60_000) return "刚刚";
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "昨天";
  if (days < 7) return `${days}天前`;
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatFullDate(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
