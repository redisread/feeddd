import { Scroll, Text, View } from "nsh";
import type { Article, Feed, Highlight, ThemePalette } from "../core/index.ts";
import { EmptyState, PillButton } from "./components.tsx";
import { formatRelativeTime, HIGHLIGHT_COLORS } from "./format.ts";

export function HighlightsView(props: {
  highlights: Highlight[];
  articles: Article[];
  feeds: Feed[];
  palette: ThemePalette;
  onOpenArticle: (articleId: string) => void;
  onRemoveHighlight: (id: string) => void;
  bottomInset?: number;
}) {
  const articleTitle = (id: string) =>
    props.articles.find((a) => a.id === id)?.title ?? "原文章";
  const feedTitle = (id: string) =>
    props.feeds.find((f) => f.id === id)?.title ?? "订阅源";

  return (
    <View class="w-full min-w-0 flex-1 overflow-hidden" style={{ backgroundColor: props.palette.background }}>
      <View
        class="border-b px-5 py-3.5"
        style={{
          backgroundColor: props.palette.surface,
          borderColor: props.palette.border,
        }}
      >
        <Text class="text-lg font-bold" style={{ color: props.palette.foreground }}>
          高亮笔记（{props.highlights.length}）
        </Text>
      </View>

      {props.highlights.length === 0 ? (
        <EmptyState
          title="还没有高亮笔记"
          description="阅读任意文章时轻点段落或引用，即可沉淀到此处。"
          palette={props.palette}
        />
      ) : (
        <Scroll class="flex-1" contentInset={{ bottom: props.bottomInset ?? 32 }}>
          <View class="w-full max-w-3xl self-center gap-3 p-5">
            <Each of={props.highlights} key={(h) => h.id}>
              {(h) => (
                <View
                  class="gap-2 rounded-2xl border p-4"
                  style={{
                    backgroundColor: props.palette.surface,
                    borderColor: props.palette.border,
                  }}
                >
                  <View
                    class="rounded-r-lg border-l-4 px-3 py-2"
                    style={{
                      borderColor: HIGHLIGHT_COLORS[h().color].border,
                      backgroundColor: HIGHLIGHT_COLORS[h().color].bg,
                    }}
                  >
                    <Text class="text-sm leading-relaxed" style={{ color: props.palette.foreground }}>
                      {h().quote}
                    </Text>
                  </View>
                  {h().note ? (
                    <Text class="text-sm" style={{ color: props.palette.foreground }}>
                      {h().note}
                    </Text>
                  ) : null}
                  <View class="flex-row flex-wrap items-center justify-between gap-2 pt-1">
                    <Text class="text-xs" style={{ color: props.palette.mutedForeground }}>
                      {feedTitle(h().feedId)} · {articleTitle(h().articleId)} ·{" "}
                      {formatRelativeTime(h().createdAt)}
                    </Text>
                    <View class="flex-row items-center gap-1.5">
                      <PillButton
                        label="打开原文"
                        onPress={() => props.onOpenArticle(h().articleId)}
                        palette={props.palette}
                        compact
                      />
                      <PillButton
                        label="删除"
                        onPress={() => props.onRemoveHighlight(h().id)}
                        palette={props.palette}
                        variant="ghost"
                        compact
                      />
                    </View>
                  </View>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      )}
    </View>
  );
}
