import { Scroll, Text, View } from "nsh";
import type {
  Feed,
  Folder,
  ReadingMode,
  SmartView,
  ThemePalette,
} from "../core/index.ts";
import { CountBadge, HealthDot, PillButton } from "./components.tsx";
import { formatRelativeTime } from "./format.ts";

export const SMART_VIEWS: Array<{ id: SmartView; label: string; short: string }> = [
  { id: "today", label: "今天", short: "今天" },
  { id: "unread", label: "未读", short: "未读" },
  { id: "starred", label: "星标", short: "星标" },
  { id: "read_later", label: "稍后读", short: "稍后" },
  { id: "highlights", label: "高亮笔记", short: "高亮" },
  { id: "all", label: "全部", short: "全部" },
];

export function Sidebar(props: {
  palette: ThemePalette;
  mode: ReadingMode;
  activeView: SmartView | null;
  activeFolderId: string | null;
  activeFeedId: string | null;
  folders: Folder[];
  feeds: Feed[];
  getViewCount: (view: SmartView) => number;
  getFolderUnread: (folderId: string) => number;
  getFeedUnread: (feedId: string) => number;
  isRefreshing: boolean;
  onSelectView: (view: SmartView) => void;
  onSelectFolder: (folderId: string) => void;
  onSelectFeed: (feedId: string) => void;
  onToggleMode: () => void;
  onRefresh: () => void;
  onOpenAddFeed: () => void;
  onOpenOpml: () => void;
  onOpenRules: () => void;
  onOpenShortcuts?: () => void;
  fullWidth?: boolean;
}) {
  const showCounts = () => props.mode === "inbox";

  return (
    <View
      class={
        props.fullWidth
          ? "w-full min-w-0 flex-1 overflow-hidden"
          : "w-[236px] shrink-0 overflow-hidden border-r"
      }
      style={{
        backgroundColor: props.palette.surface,
        borderColor: props.palette.border,
      }}
    >
      <View
        class="gap-2.5 border-b px-4 py-3"
        style={{ borderColor: props.palette.border }}
      >
        <View class="flex-row items-center justify-between gap-2">
          <Text
            class="text-lg font-bold tracking-[-0.03em]"
            style={{ color: props.palette.foreground }}
          >
            feeddd
          </Text>
          <PillButton
            label={props.isRefreshing ? "刷新中" : "刷新"}
            onPress={props.onRefresh}
            palette={props.palette}
            variant="ghost"
            compact
            disabled={props.isRefreshing}
          />
        </View>
        <View class="flex-row items-center gap-1.5">
          <PillButton
            label={props.mode === "inbox" ? "Inbox 模式" : "Calm River"}
            accessibilityLabel="切换阅读模式"
            onPress={props.onToggleMode}
            palette={props.palette}
            variant={props.mode === "river" ? "active" : "secondary"}
            compact
          />
          {props.onOpenShortcuts ? (
            <PillButton
              label="?"
              accessibilityLabel="键盘快捷键"
              onPress={props.onOpenShortcuts}
              palette={props.palette}
              variant="ghost"
              compact
            />
          ) : null}
        </View>
      </View>

      <Scroll class="flex-1">
        <View class="gap-4 px-3 py-3">
          <View class="gap-0.5">
            <Each of={SMART_VIEWS} key={(item) => item.id}>
              {(item) => {
                const selected = () =>
                  props.activeView === item().id &&
                  !props.activeFolderId &&
                  !props.activeFeedId;
                return (
                  <View
                    role="button"
                    accessibilityLabel={item().label}
                    accessibilityState={{ pressed: selected() }}
                    onPress={() => props.onSelectView(item().id)}
                    class="min-h-9 flex-row items-center justify-between rounded-lg px-2.5 py-1.5"
                    style={{
                      backgroundColor: selected()
                        ? props.palette.accentSoft
                        : "transparent",
                    }}
                  >
                    <Text
                      class={selected() ? "text-sm font-semibold" : "text-sm font-medium"}
                      style={{
                        color: selected()
                          ? props.palette.accent
                          : props.palette.foreground,
                      }}
                    >
                      {item().label}
                    </Text>
                    {showCounts() && item().id !== "all" ? (
                      <CountBadge
                        count={props.getViewCount(item().id)}
                        palette={props.palette}
                        muted={!selected()}
                      />
                    ) : null}
                  </View>
                );
              }}
            </Each>
          </View>

          <View class="gap-2">
            <Text
              class="px-2.5 text-xs font-semibold tracking-[0.06em]"
              style={{ color: props.palette.mutedForeground }}
            >
              订阅源
            </Text>
            <Each of={props.folders} key={(folder) => folder.id}>
              {(folder) => {
                const folderFeeds = () =>
                  props.feeds.filter((f) => f.folderId === folder().id);
                const folderSelected = () =>
                  props.activeFolderId === folder().id && !props.activeFeedId;
                return (
                  <View class="gap-0.5">
                    <View
                      role="button"
                      accessibilityLabel={folder().name}
                      accessibilityState={{ pressed: folderSelected() }}
                      onPress={() => props.onSelectFolder(folder().id)}
                      class="min-h-8 flex-row items-center justify-between rounded-lg px-2.5 py-1"
                      style={{
                        backgroundColor: folderSelected()
                          ? props.palette.accentSoft
                          : "transparent",
                      }}
                    >
                      <Text
                        class="text-xs font-semibold"
                        style={{
                          color: folderSelected()
                            ? props.palette.accent
                            : props.palette.mutedForeground,
                        }}
                      >
                        {folder().name}
                      </Text>
                      {showCounts() ? (
                        <CountBadge
                          count={props.getFolderUnread(folder().id)}
                          palette={props.palette}
                          muted
                        />
                      ) : null}
                    </View>
                    <Each of={folderFeeds()} key={(feed) => feed.id}>
                      {(feed) => {
                        const feedSelected = () => props.activeFeedId === feed().id;
                        return (
                          <View
                            role="button"
                            accessibilityLabel={feed().title}
                            accessibilityState={{ pressed: feedSelected() }}
                            onPress={() => props.onSelectFeed(feed().id)}
                            class="min-h-8 flex-row items-center justify-between gap-2 rounded-lg pl-4 pr-2.5 py-1"
                            style={{
                              backgroundColor: feedSelected()
                                ? props.palette.accentSoft
                                : "transparent",
                            }}
                          >
                            <View class="min-w-0 flex-1 flex-row items-center gap-2">
                              <HealthDot health={feed().health} palette={props.palette} />
                              <View class="min-w-0 flex-1">
                                <Text
                                  class="text-sm"
                                  style={{
                                    color: feedSelected()
                                      ? props.palette.accent
                                      : props.palette.foreground,
                                    fontWeight: feedSelected() ? "600" : "400",
                                    numberOfLines: 1,
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {feed().title}
                                </Text>
                                {feed().health === "error" && feed().lastError ? (
                                  <Text
                                    class="text-[10px]"
                                    style={{
                                      color: "#DC2626",
                                      numberOfLines: 1,
                                      textOverflow: "ellipsis",
                                    }}
                                  >
                                    异常：{feed().lastError}
                                  </Text>
                                ) : feed().lastFetchedAt ? (
                                  <Text
                                    class="text-[10px]"
                                    style={{ color: props.palette.mutedForeground }}
                                  >
                                    更新于 {formatRelativeTime(feed().lastFetchedAt!)}
                                  </Text>
                                ) : null}
                              </View>
                            </View>
                            {showCounts() ? (
                              <CountBadge
                                count={props.getFeedUnread(feed().id)}
                                palette={props.palette}
                                muted={!feedSelected()}
                              />
                            ) : null}
                          </View>
                        );
                      }}
                    </Each>
                  </View>
                );
              }}
            </Each>
          </View>
        </View>
      </Scroll>

      <View
        class="flex-row flex-wrap gap-1.5 border-t px-3 py-2.5"
        style={{ borderColor: props.palette.border }}
      >
        <PillButton
          label="+ 订阅"
          onPress={props.onOpenAddFeed}
          palette={props.palette}
          variant="primary"
          compact
        />
        <PillButton
          label="OPML"
          onPress={props.onOpenOpml}
          palette={props.palette}
          compact
        />
        <PillButton
          label="规则"
          onPress={props.onOpenRules}
          palette={props.palette}
          compact
        />
      </View>
    </View>
  );
}
