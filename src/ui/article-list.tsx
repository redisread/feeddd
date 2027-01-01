import { Image, List, Text, View } from "nsh";
import { ContextMenu, Input, MenuItem } from "nsh/base";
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
  onRefresh?: () => void;
  refreshing?: boolean;
  onSelectArticle: (id: string) => void;
  onToggleStar: (id: string) => void;
  onToggleReadLater: (id: string) => void;
  onToggleRead: (id: string, read: boolean) => void;
  onOpenMenu?: () => void;
  fullWidth?: boolean;
  bottomInset?: number;
  /** Removes the web-style toolbar when the native NavPage owns the header. */
  mobileNative?: boolean;
}) {
  const feedTitles = new Map(props.feeds.map((feed) => [feed.id, feed.title]));
  const feedTitle = (feedId: string) => feedTitles.get(feedId) ?? "未知源";
  const unreadCount = () => props.articles.filter((article) => !article.isRead).length;

  const renderArticle = (article: () => Article) => {
    const item = article();
    const selected = props.selectedArticleId === item.id;
    const dimRead = props.mode === "inbox" && item.isRead && !selected;
    const trigger = (
      <View
        role="button"
        accessibilityLabel={item.title}
        accessibilityState={{ pressed: selected }}
        onPress={() => props.onSelectArticle(item.id)}
        activeStyle={{ opacity: 0.72, transform: [{ scale: 0.995 }] }}
        class="w-full min-w-0 overflow-hidden border-b px-4 py-3.5"
        style={{
          backgroundColor: selected ? props.palette.accentSoft : props.palette.background,
          borderColor: props.palette.border,
          borderCurve: "continuous",
        }}
      >
        <View class="w-full min-w-0 flex-row items-center gap-3">
          <View class="min-w-0 flex-1 gap-1.5">
            <View class="w-full min-w-0 flex-row items-center justify-between gap-2">
              <View class="min-w-0 flex-1 flex-row items-center gap-1.5">
                <View
                  class="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      props.mode === "inbox" && !item.isRead
                        ? props.palette.accent
                        : props.palette.border,
                    borderWidth: props.mode === "inbox" && !item.isRead ? 0 : 1,
                    borderColor: props.palette.mutedForeground,
                  }}
                />
                {item.isHighlightedByRule ? (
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
                {item.isStarred ? (
                  <Text
                    accessibilityLabel="已星标"
                    class="shrink-0 text-xs"
                    style={{ color: props.palette.accent }}
                  >
                    ★
                  </Text>
                ) : null}
                {item.isReadLater ? (
                  <Text
                    accessibilityLabel="已加入稍后读"
                    class="shrink-0 text-xs"
                    style={{ color: props.palette.mutedForeground }}
                  >
                    ◷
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
                  {feedTitle(item.feedId)}
                </Text>
              </View>
              <Text
                class="shrink-0 text-xs"
                style={{ color: props.palette.mutedForeground }}
              >
                {formatRelativeTime(item.publishedAt)}
                {props.showReadTime ? ` · ${item.readTimeMinutes}分钟` : ""}
              </Text>
            </View>

            <Text
              class="w-full min-w-0 text-[15px] leading-snug"
              style={{
                color: dimRead ? props.palette.mutedForeground : props.palette.foreground,
                fontWeight: item.isRead || props.mode === "river" ? "500" : "700",
                numberOfLines: 2,
                textOverflow: "ellipsis",
              }}
            >
              {item.title}
            </Text>

            <Text
              class="w-full min-w-0 text-xs leading-relaxed"
              style={{
                color: props.palette.mutedForeground,
                numberOfLines: 2,
                textOverflow: "ellipsis",
              }}
            >
              {item.summary}
            </Text>
          </View>

          {item.coverImageUrl ? (
            <Image
              src={item.coverImageUrl}
              accessibilityLabel="文章配图"
              class="h-[68px] w-[68px] shrink-0 rounded-xl"
              style={{ objectFit: "cover" }}
            />
          ) : null}
        </View>
      </View>
    );

    return (
      <ContextMenu
        title="文章操作"
        trigger={trigger}
        items={[
          {
            id: "star",
            label: item.isStarred ? "取消星标" : "加入星标",
            icon: item.isStarred ? "star.slash" : "star",
            checked: item.isStarred,
          },
          {
            id: "later",
            label: item.isReadLater ? "移出稍后读" : "加入稍后读",
            icon: "clock",
            checked: item.isReadLater,
          },
          {
            id: "read",
            label: item.isRead ? "标为未读" : "标为已读",
            icon: item.isRead ? "circle" : "checkmark.circle",
          },
          { id: "open", label: "打开文章", icon: "book" },
        ]}
        onSelect={({ id }) => {
          if (id === "star") props.onToggleStar(item.id);
          else if (id === "later") props.onToggleReadLater(item.id);
          else if (id === "read") props.onToggleRead(item.id, !item.isRead);
          else if (id === "open") props.onSelectArticle(item.id);
        }}
      >
        <MenuItem onSelect={() => props.onToggleStar(item.id)}>
          {item.isStarred ? "取消星标" : "加入星标"}
        </MenuItem>
        <MenuItem onSelect={() => props.onToggleReadLater(item.id)}>
          {item.isReadLater ? "移出稍后读" : "加入稍后读"}
        </MenuItem>
        <MenuItem onSelect={() => props.onToggleRead(item.id, !item.isRead)}>
          {item.isRead ? "标为未读" : "标为已读"}
        </MenuItem>
        <MenuItem onSelect={() => props.onSelectArticle(item.id)}>打开文章</MenuItem>
      </ContextMenu>
    );
  };

  const list = props.articles.length === 0 ? (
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
    <List
      each={props.articles}
      keyExtractor={(article) => article.id}
      estimatedItemSize={108}
      refreshing={props.refreshing}
      onRefresh={props.onRefresh}
      contentStyle={{ paddingBottom: props.bottomInset ?? 24 }}
      class="w-full min-w-0 flex-1"
      testID="article-list"
    >
      {(article) => renderArticle(article)}
    </List>
  );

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
      {props.mobileNative ? null : (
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
      )}
      {list}
    </View>
  );
}
