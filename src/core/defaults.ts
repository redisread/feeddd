import type { ReaderPrefs, ReaderTheme, StoreSnapshot } from "./types.ts";

export const STORE_SCHEMA_VERSION = 1;

export interface ThemePalette {
  id: ReaderTheme;
  label: string;
  background: string;
  surface: string;
  foreground: string;
  mutedForeground: string;
  border: string;
  accent: string;
  accentSoft: string;
}

export const READER_THEMES: Record<ReaderTheme, ThemePalette> = {
  paper: {
    id: "paper",
    label: "Paper",
    background: "#FAF8F5",
    surface: "#FFFFFF",
    foreground: "#1C1B18",
    mutedForeground: "#66625A",
    border: "#E5DFD5",
    accent: "#0F766E",
    accentSoft: "#CCFBF1",
  },
  sepia: {
    id: "sepia",
    label: "Sepia",
    background: "#F4ECD8",
    surface: "#FAF4E6",
    foreground: "#3B2F1E",
    mutedForeground: "#7A6A52",
    border: "#DFD3B8",
    accent: "#9A3412",
    accentSoft: "#FFEDD5",
  },
  ink: {
    id: "ink",
    label: "Ink",
    background: "#1B1E24",
    surface: "#232830",
    foreground: "#E6E8EC",
    mutedForeground: "#9AA3B2",
    border: "#343B46",
    accent: "#2DD4BF",
    accentSoft: "#134E4A",
  },
  oled: {
    id: "oled",
    label: "OLED",
    background: "#000000",
    surface: "#111214",
    foreground: "#EDEDED",
    mutedForeground: "#8E9299",
    border: "#26282C",
    accent: "#38BDF8",
    accentSoft: "#0C4A6E",
  },
};

export const DEFAULT_READER_PREFS: ReaderPrefs = {
  mode: "inbox",
  theme: "paper",
  fontFamily: "serif",
  fontSize: 17,
  lineHeight: 1.68,
  contentWidth: 680,
  sortOrder: "newest",
  showImages: true,
  showReadTime: true,
  autoMarkReadOnScroll: false,
  autoMarkReadOnOpen: true,
};

export function createEmptySnapshot(
  prefs: ReaderPrefs = { ...DEFAULT_READER_PREFS },
): StoreSnapshot {
  return {
    version: STORE_SCHEMA_VERSION,
    feeds: [],
    folders: [],
    articles: [],
    highlights: [],
    rules: [],
    prefs: { ...prefs },
    isRefreshing: false,
  };
}
