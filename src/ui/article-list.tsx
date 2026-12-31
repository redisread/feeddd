import { Scroll, Text, View } from "nsh";
import { Input } from "nsh/base";
import type { Article, Feed, FeedSortOrder, ReadingMode, ThemePalette } from "../core/index.ts";
import { EmptyState, PillButton } from "./components.tsx";
import { formatRelativeTime } from "./format.ts";

export function ArticleList(props: {
  title: string;
  palette: ThemePalette;
  mode: ReadingMode;
  sortOrder: FeedSortOrder;
  articles: Article[];
  feeds: Feed[];
  selectedArticleId: string | null;
  searchQuery: string;
  showReadTime: boolean;
  onSearchChange: (q: string) => void;
  onToggleMode: () => void;
  onToggleSort: () => void;
  onMarkAllRead: () => void;
  onSelectArticle: (id: string) => void;
  onToggleStar: (id: string) => void;
  onToggleReadLater: (id: string) => void;
  onToggleRead: (id: string, read: boolean) => void;
  onOpenMenu?: () => void;
  fullWidth?: boolean;
  bottomInset?: number;
}) {
  const feedTitle = (feedId: string) =>
    props.feeds.find((f) => f.id === feedId)?.title ?? "未知源";
  const unreadCount = () => props.articles.filter((a) => !a.isRead).length;

  return (
    <View
      class={
        props.fullWidth
          ? "w-full min-w-0 flex-1 overflow-hidden"
          : "w-[330px] shrink-0 overflow-hidden border-r"
      }
      style={{
        backgroundColor: props.palette.background,
        borderColor: props.palette.border,
      }}
    >
      <View
        class="w-full min-w-0 gap-2.5 border-b px-4 py-3"
        style={{
          backgroundColor: props.palette.surface,
          borderColor: props.palette.border,
        }}
      >
        <View class="w-full min-w-0 flex-row items-center justify-between gap-2">
          <View class="min-w-0 flex-1 flex-row items-center gap-2">
            {props.onOpenMenu ? (
              <PillButton
                label="导航"
                onPress={props.onOpenMenu}
                palette={props.palette}
                compact
              />
            ) : null}
            <Text
              class="min-w-0 flex-1 text-base font-bold"
              style={{
                color: props.palette.foreground,
                numberOfLines: 1,
                textOverflow: "ellipsis",
              }}
            >
              {props.title}
            </Text>
          </View>
          <View class="shrink-0 flex-row items-center gap-1">
            <PillButton
              label={props.sortOrder === "newest" ? "最新" : "最旧"}
              onPress={props.onToggleSort}
              palette={props.palette}
              variant="ghost"
              compact
            />
            {props.mode === "inbox" && unreadCount() > 0 ? (
              <PillButton
                label="全已读"
                accessibilityLabel="全部标为已读"
                onPress={props.onMarkAllRead}
                palette={props.palette}
                compact
              />
            ) : null}
          </View>
        </View>

        <View class="w-full min-w-0 flex-row items-center gap-2">
          <Input
            accessibilityLabel="搜索文章"
            placeholder="搜索标题、摘要或订阅源…"
            value={props.searchQuery}
            onChange={(e) => props.onSearchChange(e.value)}
            class="min-h-9 min-w-0 flex-1 rounded-full border px-3 text-sm"
            style={{
              backgroundColor: props.palette.background,
              borderColor: props.palette.border,
              color: props.palette.foreground,
            }}
          />
          {props.fullWidth ? (
            <View class="shrink-0">
              <PillButton
                label={props.mode === "inbox" ? "Inbox" : "River"}
                accessibilityLabel="切换阅读模式"
                onPress={props.onToggleMode}
                palette={props.palette}
                variant={props.mode === "river" ? "active" : "secondary"}
                compact
              />
            </View>
          ) : null}
        </View>
      </View>

      {props.articles.length === 0 ? (
        <EmptyState
          title="这里很安静"
          description={
            props.searchQuery.trim()
              ? "没有匹配的文章，试试其他关键词。"
              : props.mode === "inbox"
                ? "当前视图已全部读完，享受片刻留白。"
                : "暂时没有新内容。"
          }
          palette={props.palette}
        />
      ) : (
        <Scroll
          class="w-full min-w-0 flex-1"
          contentInset={{ bottom: props.bottomInset ?? 24 }}
        >
          <View class="w-full min-w-0 gap-0">
            <Each of={props.articles} key={(article) => article.id}>
              {(article) => {
                const selected = () => props.selectedArticleId === article().id;
                const dimRead = () =>
                  props.mode === "inbox" && article().isRead && !selected();
                return (
                  <View
                    role="button"
                    accessibilityLabel={article().title}
                    accessibilityState={{ pressed: selected() }}
                    onPress={() => props.onSelectArticle(article().id)}
                    class="w-full min-w-0 gap-1.5 overflow-hidden border-b px-4 py-3.5"
                    style={{
                      backgroundColor: selected()
                        ? props.palette.accentSoft
                        : props.palette.background,
                      borderColor: props.palette.border,
                    }}
                  >
                    <View class="w-full min-w-0 flex-row items-center justify-between gap-2">
                      <View class="min-w-0 flex-1 flex-row items-center gap-1.5">
                        {props.mode === "inbox" && !article().isRead ? (
                          <View
                            class="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: props.palette.accent }}
                          />
                        ) : null}
                        {article().isHighlightedByRule ? (
                          <Text
                            class="shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: props.palette.accentSoft,
                              color: props.palette.accent,
                            }}
                          >
                            加权
                          </Text>
                        ) : null}
                        <Text
                          class="min-w-0 flex-1 text-xs font-medium"
                          style={{
                            color: props.palette.mutedForeground,
                            numberOfLines: 1,
                            textOverflow: "ellipsis",
                          }}
                        >
                          {feedTitle(article().feedId)}
                        </Text>
                      </View>
                      <Text
                        class="shrink-0 text-xs"
                        style={{ color: props.palette.mutedForeground }}
                      >
                        {formatRelativeTime(article().publishedAt)}
                        {props.showReadTime ? ` · ${article().readTimeMinutes}分钟` : ""}
                      </Text>
                    </View>

                    <Text
                      class="w-full min-w-0 text-[15px] leading-snug"
                      style={{
                        color: dimRead()
                          ? props.palette.mutedForeground
                          : props.palette.foreground,
                        fontWeight: article().isRead || props.mode === "river" ? "500" : "700",
                        numberOfLines: 2,
                        textOverflow: "ellipsis",
                      }}
                    >
                      {article().title}
                    </Text>

                    <Text
                      class="w-full min-w-0 text-xs leading-relaxed"
                      style={{
                        color: props.palette.mutedForeground,
                        numberOfLines: 2,
                        textOverflow: "ellipsis",
                      }}
                    >
                      {article().summary}
                    </Text>

                    <View class="w-full min-w-0 flex-row flex-wrap items-center gap-1.5 pt-0.5">
                      <PillButton
                        label={article().isStarred ? "已星标" : "星标"}
                        onPress={() => props.onToggleStar(article().id)}
                        palette={props.palette}
                        variant={article().isStarred ? "active" : "ghost"}
                        compact
                      />
                      <PillButton
                        label={article().isReadLater ? "已在稍后" : "稍后读"}
                        onPress={() => props.onToggleReadLater(article().id)}
                        palette={props.palette}
                        variant={article().isReadLater ? "active" : "ghost"}
                        compact
                      />
                      {props.mode === "inbox" ? (
                        <PillButton
                          label={article().isRead ? "标未读" : "标已读"}
                          onPress={() => props.onToggleRead(article().id, !article().isRead)}
                          palette={props.palette}
                          variant="ghost"
                          compact
                        />
                      ) : null}
                    </View>
                  </View>
                );
              }}
            </Each>
          </View>
        </Scroll>
      )}
    </View>
  );
}
