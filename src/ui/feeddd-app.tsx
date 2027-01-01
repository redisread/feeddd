import {
  effect,
  openUrl,
  setColorScheme,
  setTheme,
  signal,
  Text,
  View,
  windowSize,
} from "nsh";
import { createNavStack, NavPage, NavStack } from "nsh/base";
import { BackHandler, Haptics, Icon, TabBar } from "nsh/mobile";
import {
  type FeedddStore,
  type Highlight,
  READER_THEMES,
  type ReaderPrefs,
  type SmartView,
  type StarterFeed,
} from "../core/index.ts";
import { ArticleList } from "./article-list.tsx";
import { PillButton } from "./components.tsx";
import { isIOS, isMobileOS, isWeb } from "./format.ts";
import { HighlightsView } from "./highlights-view.tsx";
import { AddFeedModal, OpmlModal, RulesModal } from "./modals.tsx";
import { ReaderPane } from "./reader-pane.tsx";
import { ShortcutsModal } from "./shortcuts-modal.tsx";
import { SMART_VIEWS, Sidebar } from "./sidebar.tsx";

type ModalKind = "none" | "add_feed" | "opml" | "rules" | "shortcuts" | "drawer";
type MobileTab = "today" | "feeds" | "saved" | "search";
type MobileRoute =
  | { type: "tab"; tab: MobileTab }
  | { type: "reader"; articleId: string };

const MOBILE_TABS: Array<{
  id: MobileTab;
  title: string;
  symbol: string;
  selectedSymbol: string;
}> = [
  { id: "today", title: "今天", symbol: "sun.max", selectedSymbol: "sun.max.fill" },
  { id: "feeds", title: "订阅", symbol: "tray.full", selectedSymbol: "tray.full.fill" },
  { id: "saved", title: "收藏", symbol: "bookmark", selectedSymbol: "bookmark.fill" },
  { id: "search", title: "搜索", symbol: "magnifyingglass", selectedSymbol: "magnifyingglass" },
];

export function FeedddApp(props: {
  store: FeedddStore;
  starterPack?: StarterFeed[];
  autoRefreshOnEmpty?: boolean;
}) {
  const snapshot = signal(props.store.getSnapshot());
  const activeView = signal<SmartView | null>("unread");
  const activeFolderId = signal<string | null>(null);
  const activeFeedId = signal<string | null>(null);
  const selectedArticleId = signal<string | null>(null);
  const searchQuery = signal("");
  const mobileTab = signal<MobileTab>("today");
  const mobileNav = createNavStack<MobileRoute>([{ type: "tab", tab: "today" }]);
  const savedSubView = signal<"starred" | "read_later" | "highlights">("starred");
  const modal = signal<ModalKind>("none");
  const fetchingFullTextId = signal<string | null>(null);
  const fullTextError = signal<string | null>(null);
  const refreshNotice = signal<string | null>(null);
  const storeReady = signal(false);

  async function runRefresh() {
    refreshNotice.set(null);
    try {
      const summary = await props.store.refreshAll();
      if (summary.errorCount > 0) {
        refreshNotice.set(
          `刷新完成：新增 ${summary.totalAdded} 篇，${summary.errorCount} 个订阅源异常，可点击重试。`,
        );
      } else if (summary.totalAdded > 0) {
        refreshNotice.set(`已更新 ${summary.totalAdded} 篇新文章。`);
      }
    } catch (error) {
      refreshNotice.set(error instanceof Error ? error.message : "刷新失败，请检查网络后重试");
    }
  }

  effect(() => {
    const unsubscribe = props.store.subscribe((next) => snapshot.set(next));
    void (async () => {
      await props.store.init(
        props.starterPack ? { starterPack: props.starterPack } : undefined,
      );
      storeReady.set(true);
      const snap = props.store.getSnapshot();
      if (props.autoRefreshOnEmpty && snap.articles.length === 0 && snap.feeds.length > 0) {
        void runRefresh();
      }
    })();
    return unsubscribe;
  });

  // Keep NSH theme tokens & color scheme synced with active ReaderTheme.
  effect(() => {
    const themeId = snapshot().prefs.theme;
    const p = READER_THEMES[themeId];
    const isDark = themeId === "ink" || themeId === "oled";
    setColorScheme(isDark ? "dark" : "light");
    const vars = {
      primary: p.accent,
      "primary-foreground": "#ffffff",
      background: p.background,
      foreground: p.foreground,
      border: p.border,
      ring: p.accent,
    };
    setTheme({ cssVars: { light: vars, dark: vars } });
  });

  // Native NavStack owns reader back gestures. Keep modal dismissal ahead of app exit.
  effect(() => {
    if (!isMobileOS) return;
    return BackHandler.on("press", () => {
      if (modal() !== "none") {
        modal.set("none");
        return true;
      }
      return false;
    });
  });

  const palette = () => READER_THEMES[snapshot().prefs.theme];
  const width = () => windowSize().width || 1200;
  const layout = () => (width() >= 960 ? "desktop" : width() >= 640 ? "tablet" : "mobile");

  const hapticTap = () => {
    if (isIOS) Haptics.selection();
  };

  const articles = () => {
    const snap = snapshot();
    void snap;
    if (layout() === "mobile" && mobileTab() === "saved") {
      return props.store.queryArticles({
        view: savedSubView(),
        query: searchQuery(),
      });
    }
    if (layout() === "mobile" && mobileTab() === "search") {
      return props.store.queryArticles({
        query: searchQuery(),
      });
    }
    return props.store.queryArticles({
      view: activeFolderId() || activeFeedId() ? undefined : (activeView() ?? "unread"),
      folderId: activeFolderId() ?? undefined,
      feedId: activeFeedId() ?? undefined,
      query: searchQuery(),
    });
  };

  const selectedArticle = () => {
    const id = selectedArticleId();
    if (!id) return undefined;
    void snapshot();
    return props.store.getArticle(id);
  };

  const selectedIndex = () => {
    const id = selectedArticleId();
    if (!id) return -1;
    return articles().findIndex((a) => a.id === id);
  };

  const currentTitle = () => {
    if (layout() === "mobile" && mobileTab() === "search") return "搜索";
    if (layout() === "mobile" && mobileTab() === "saved") {
      return savedSubView() === "starred"
        ? "星标"
        : savedSubView() === "read_later"
          ? "稍后读"
          : "高亮笔记";
    }
    if (activeFeedId()) {
      return snapshot().feeds.find((f) => f.id === activeFeedId())?.title ?? "订阅源";
    }
    if (activeFolderId()) {
      return snapshot().folders.find((f) => f.id === activeFolderId())?.name ?? "文件夹";
    }
    return SMART_VIEWS.find((v) => v.id === activeView())?.label ?? "全部";
  };

  const isHighlightsScreen = () => {
    if (layout() === "mobile" && mobileTab() === "saved" && savedSubView() === "highlights") {
      return true;
    }
    return !activeFolderId() && !activeFeedId() && activeView() === "highlights";
  };

  const getViewCount = (view: SmartView) => {
    void snapshot();
    if (view === "highlights") return snapshot().highlights.length;
    return props.store.queryArticles({ view, unreadOnly: view === "today" || view === "unread" })
      .length;
  };

  function selectView(view: SmartView) {
    hapticTap();
    activeView.set(view);
    activeFolderId.set(null);
    activeFeedId.set(null);
    if (layout() === "mobile") {
      if (view === "starred" || view === "read_later" || view === "highlights") {
        savedSubView.set(view);
        mobileTab.set("saved");
      } else {
        mobileTab.set("today");
      }
      mobileNav.setRoutes([{ type: "tab", tab: mobileTab() }]);
    }
    if (modal() === "drawer") modal.set("none");
  }

  function selectFolder(folderId: string) {
    hapticTap();
    activeFolderId.set(folderId);
    activeFeedId.set(null);
    activeView.set(null);
    if (layout() === "mobile") {
      mobileTab.set("today");
      mobileNav.setRoutes([{ type: "tab", tab: "today" }]);
    }
    if (modal() === "drawer") modal.set("none");
  }

  function selectFeed(feedId: string) {
    hapticTap();
    activeFeedId.set(feedId);
    activeFolderId.set(null);
    activeView.set(null);
    if (layout() === "mobile") {
      mobileTab.set("today");
      mobileNav.setRoutes([{ type: "tab", tab: "today" }]);
    }
    if (modal() === "drawer") modal.set("none");
  }

  function openArticle(id: string) {
    hapticTap();
    fullTextError.set(null);
    selectedArticleId.set(id);
    if (layout() === "mobile") {
      const top = mobileNav.routes()[mobileNav.routes().length - 1];
      const nextRoute = { type: "reader" as const, articleId: id };
      if (top?.type === "reader") mobileNav.replace(nextRoute);
      else mobileNav.push(nextRoute);
    }
    const prefs = snapshot().prefs;
    if (prefs.mode === "inbox" && prefs.autoMarkReadOnOpen) {
      void props.store.markRead(id, true);
    }
  }

  function stepArticle(delta: -1 | 1) {
    const list = articles();
    if (list.length === 0) return;
    const idx = selectedIndex();
    const nextIdx =
      idx < 0 ? 0 : Math.min(list.length - 1, Math.max(0, idx + delta));
    const next = list[nextIdx];
    if (next) openArticle(next.id);
  }

  async function toggleMode() {
    hapticTap();
    const next = snapshot().prefs.mode === "inbox" ? "river" : "inbox";
    await props.store.updatePrefs({ mode: next });
  }

  async function toggleSort() {
    const next = snapshot().prefs.sortOrder === "newest" ? "oldest" : "newest";
    await props.store.updatePrefs({ sortOrder: next });
  }

  async function markAllRead() {
    hapticTap();
    await props.store.markAllRead({
      feedId: activeFeedId() ?? undefined,
      folderId: activeFolderId() ?? undefined,
      view: activeFolderId() || activeFeedId() ? undefined : (activeView() ?? undefined),
    });
  }

  async function fetchFullText() {
    const id = selectedArticleId();
    if (!id || fetchingFullTextId()) return;
    fullTextError.set(null);
    fetchingFullTextId.set(id);
    try {
      await props.store.fetchFullText(id);
    } catch (error) {
      fullTextError.set(error instanceof Error ? error.message : "全文提取失败，请稍后重试");
    } finally {
      fetchingFullTextId.set(null);
    }
  }

  async function addHighlight(input: {
    blockId?: string;
    quote: string;
    note?: string;
    color: Highlight["color"];
  }) {
    const id = selectedArticleId();
    if (!id) return;
    hapticTap();
    await props.store.addHighlight({ articleId: id, ...input });
  }

  function handleKeyDown(event: { key: string; shift?: boolean; meta?: boolean; ctrl?: boolean }) {
    if (event.meta || event.ctrl) return;
    const key = event.key;
    if (key === "Escape") {
      if (modal() !== "none") {
        modal.set("none");
      } else if (layout() === "mobile" && mobileNav.routes().length > 1) {
        mobileNav.pop();
      }
      return;
    }
    if (modal() !== "none") return;
    if (key === "j") stepArticle(1);
    else if (key === "k") stepArticle(-1);
    else if (key === "m") {
      const a = selectedArticle();
      if (a) void props.store.markRead(a.id, !a.isRead);
    } else if (key === "s") {
      const a = selectedArticle();
      if (a) void props.store.toggleStar(a.id);
    } else if (key === "l") {
      const a = selectedArticle();
      if (a) void props.store.toggleReadLater(a.id);
    } else if (key === "f") {
      void fetchFullText();
    } else if (key === "v") {
      const a = selectedArticle();
      if (a) void openUrl(a.url);
    } else if (key === "r") {
      void runRefresh();
    } else if (key === "A" && event.shift) {
      void markAllRead();
    } else if (key === "?") {
      modal.set("shortcuts");
    }
  }

  const sidebarNode = (fullWidth = false) => (
    <Sidebar
      palette={palette()}
      mode={snapshot().prefs.mode}
      activeView={activeView()}
      activeFolderId={activeFolderId()}
      activeFeedId={activeFeedId()}
      folders={snapshot().folders}
      feeds={snapshot().feeds}
      getViewCount={getViewCount}
      getFolderUnread={(id) => props.store.getUnreadCount({ folderId: id })}
      getFeedUnread={(id) => props.store.getUnreadCount({ feedId: id })}
      isRefreshing={snapshot().isRefreshing}
      onSelectView={selectView}
      onSelectFolder={selectFolder}
      onSelectFeed={selectFeed}
      onToggleMode={() => void toggleMode()}
      onRefresh={() => void runRefresh()}
      onOpenAddFeed={() => modal.set("add_feed")}
      onOpenOpml={() => modal.set("opml")}
      onOpenRules={() => modal.set("rules")}
      onOpenShortcuts={layout() === "desktop" ? () => modal.set("shortcuts") : undefined}
      fullWidth={fullWidth}
    />
  );

  const listNode = (opts?: {
    fullWidth?: boolean;
    onOpenMenu?: () => void;
    bottomInset?: number;
    mobileNative?: boolean;
  }) => (
    <ArticleList
      title={currentTitle()}
      palette={palette()}
      mode={snapshot().prefs.mode}
      sortOrder={snapshot().prefs.sortOrder}
      articles={articles()}
      feeds={snapshot().feeds}
      selectedArticleId={selectedArticleId()}
      searchQuery={searchQuery()}
      showReadTime={snapshot().prefs.showReadTime}
      onSearchChange={(q) => searchQuery.set(q)}
      onToggleMode={() => void toggleMode()}
      onToggleSort={() => void toggleSort()}
      onMarkAllRead={() => void markAllRead()}
      onRefresh={() => void runRefresh()}
      refreshing={snapshot().isRefreshing}
      onSelectArticle={openArticle}
      onToggleStar={(id) => {
        hapticTap();
        void props.store.toggleStar(id);
      }}
      onToggleReadLater={(id) => {
        hapticTap();
        void props.store.toggleReadLater(id);
      }}
      onToggleRead={(id, read) => {
        hapticTap();
        void props.store.markRead(id, read);
      }}
      onOpenMenu={opts?.onOpenMenu}
      fullWidth={opts?.fullWidth}
      bottomInset={opts?.bottomInset}
      mobileNative={opts?.mobileNative}
    />
  );

  const readerNode = (opts?: {
    onBack?: () => void;
    bottomInset?: number;
    nativeNavigation?: boolean;
  }) => {
    const a = selectedArticle();
    return (
      <ReaderPane
        article={a}
        feed={a ? props.store.getFeed(a.feedId) : undefined}
        highlights={a ? props.store.getHighlightsForArticle(a.id) : []}
        prefs={snapshot().prefs}
        palette={palette()}
        hasPrev={selectedIndex() > 0}
        hasNext={selectedIndex() >= 0 && selectedIndex() < articles().length - 1}
        isFetchingFullText={fetchingFullTextId() === a?.id}
        fullTextError={fullTextError()}
        onBack={opts?.onBack}
        onPrev={() => stepArticle(-1)}
        onNext={() => stepArticle(1)}
        onToggleRead={() => {
          if (a) {
            hapticTap();
            void props.store.markRead(a.id, !a.isRead);
          }
        }}
        onToggleStar={() => {
          if (a) {
            hapticTap();
            void props.store.toggleStar(a.id);
          }
        }}
        onToggleReadLater={() => {
          if (a) {
            hapticTap();
            void props.store.toggleReadLater(a.id);
          }
        }}
        onFetchFullText={() => void fetchFullText()}
        onUpdatePrefs={(patch: Partial<ReaderPrefs>) => void props.store.updatePrefs(patch)}
        onAddHighlight={(input) => void addHighlight(input)}
        onRemoveHighlight={(id) => void props.store.removeHighlight(id)}
        bottomInset={opts?.bottomInset}
        nativeNavigation={opts?.nativeNavigation}
      />
    );
  };

  const highlightsNode = (bottomInset?: number) => (
    <HighlightsView
      highlights={snapshot().highlights}
      articles={snapshot().articles}
      feeds={snapshot().feeds}
      palette={palette()}
      onOpenArticle={(id) => {
        activeView.set("all");
        openArticle(id);
      }}
      onRemoveHighlight={(id) => void props.store.removeHighlight(id)}
      bottomInset={bottomInset}
    />
  );

  const mobileTabIndex = () => {
    const idx = MOBILE_TABS.findIndex((t) => t.id === mobileTab());
    return Math.max(idx, 0);
  };

  const onMobileTabSelect = (tab: MobileTab) => {
    hapticTap();
    mobileTab.set(tab);
    mobileNav.setRoutes([{ type: "tab", tab }]);
    if (tab === "today") {
      activeFolderId.set(null);
      activeFeedId.set(null);
      activeView.set("today");
    }
  };

  const mobileNative = isMobileOS;
  const mobilePageTitle = (tab: MobileTab) =>
    tab === "feeds" ? "订阅" : tab === "search" ? "搜索" : currentTitle();

  const mobileTabPage = (tab: MobileTab) => {
    const nativeList = !isWeb;
    const headerItems = [
      {
        key: "mode",
        symbol: snapshot().prefs.mode === "inbox" ? "rectangle.stack" : "water.waves",
        label: "切换阅读模式",
        onPress: () => void toggleMode(),
      },
      {
        key: "refresh",
        symbol: "arrow.clockwise",
        label: "刷新",
        onPress: () => void runRefresh(),
      },
      {
        key: "mark-read",
        symbol: "checkmark.circle",
        label: "全部已读",
        onPress: () => void markAllRead(),
      },
    ];

    let content: ReturnType<typeof View>;
    if (tab === "feeds") {
      content = sidebarNode(true);
    } else if (tab === "saved") {
      content = (
        <View class="w-full min-w-0 flex-1 overflow-hidden">
          <View
            class="w-full min-w-0 flex-row items-center gap-1.5 border-b px-4 py-2.5"
            style={{
              backgroundColor: palette().surface,
              borderColor: palette().border,
            }}
          >
            <PillButton
              label="星标"
              onPress={() => savedSubView.set("starred")}
              palette={palette()}
              variant={savedSubView() === "starred" ? "active" : "secondary"}
              compact
            />
            <PillButton
              label="稍后读"
              onPress={() => savedSubView.set("read_later")}
              palette={palette()}
              variant={savedSubView() === "read_later" ? "active" : "secondary"}
              compact
            />
            <PillButton
              label="高亮"
              onPress={() => savedSubView.set("highlights")}
              palette={palette()}
              variant={savedSubView() === "highlights" ? "active" : "secondary"}
              compact
            />
          </View>
          {savedSubView() === "highlights"
            ? highlightsNode(isIOS ? 96 : 24)
            : listNode({
                fullWidth: true,
                bottomInset: isIOS ? 96 : 24,
                mobileNative: nativeList,
              })}
        </View>
      );
    } else {
      const list = listNode({
        fullWidth: true,
        bottomInset: isIOS ? 96 : 24,
        mobileNative: nativeList && tab !== "search",
      });
      content = (
        <View class="w-full min-w-0 flex-1 overflow-hidden">
          {tab === "today" && !isMobileOS ? (
            <View class="w-full min-w-0 flex-row justify-end px-4 py-1.5">
              <PillButton
                label={snapshot().prefs.mode === "inbox" ? "Inbox" : "River"}
                accessibilityLabel="切换阅读模式"
                onPress={() => void toggleMode()}
                palette={palette()}
                variant={snapshot().prefs.mode === "river" ? "active" : "ghost"}
                compact
              />
            </View>
          ) : null}
          {list}
        </View>
      );
    }

    return (
      <NavPage
        title={mobilePageTitle(tab)}
        headerLargeTitle={true}
        headerTransparent={true}
        headerBackgroundOnScroll={true}
        headerShadowVisible={false}
        headerRight={
          tab === "search" ? undefined : (
            <PillButton
              label={snapshot().prefs.mode === "inbox" ? "Inbox" : "River"}
              accessibilityLabel="切换阅读模式"
              onPress={() => void toggleMode()}
              palette={palette()}
              variant={snapshot().prefs.mode === "river" ? "active" : "ghost"}
              compact
            />
          )
        }
        ios={{ headerRightItems: tab === "search" ? [] : headerItems }}
      >
        {content}
      </NavPage>
    );
  };

  const mobilePage = (route: MobileRoute) => {
    if (route.type === "reader") {
      const article = props.store.getArticle(route.articleId);
      return (
        <NavPage
          title={article?.title ?? "阅读文章"}
          hidesBottomBarWhenPushed={true}
          popOnSwipe={true}
          ios={{
            headerRightItems: [
              {
                key: "full-text",
                symbol: "doc.text.magnifyingglass",
                label: "提取全文",
                onPress: () => void fetchFullText(),
              },
              {
                key: "star",
                symbol: article?.isStarred ? "star.fill" : "star",
                label: article?.isStarred ? "取消星标" : "星标",
                onPress: () => {
                  if (article) void props.store.toggleStar(article.id);
                },
              },
              {
                key: "open",
                symbol: "safari",
                label: "打开原文",
                onPress: () => {
                  if (article) void openUrl(article.url);
                },
              },
            ],
          }}
        >
          {readerNode({
            onBack: () => mobileNav.pop(),
            bottomInset: isIOS ? 96 : 32,
            nativeNavigation: mobileNative,
          })}
        </NavPage>
      );
    }
    return mobileTabPage(route.tab);
  };

  const MobileRoutePage = (routeProps: { route: MobileRoute }) => {
    // NavStack keeps pages mounted, so subscribe this page directly to store updates.
    void snapshot();
    return mobilePage(routeProps.route);
  };

  const legacyMobileContent = () => {
    if (mobileNav.routes().length > 1) {
      return readerNode({ onBack: () => mobileNav.pop(), bottomInset: 32 });
    }
    if (mobileTab() === "feeds") return sidebarNode(true);
    if (mobileTab() === "saved") {
      return (
        <View class="w-full min-w-0 flex-1 overflow-hidden">
          <View
            class="w-full min-w-0 flex-row items-center gap-1.5 border-b px-4 py-2.5"
            style={{ backgroundColor: palette().surface, borderColor: palette().border }}
          >
            <PillButton
              label="星标"
              onPress={() => savedSubView.set("starred")}
              palette={palette()}
              variant={savedSubView() === "starred" ? "active" : "secondary"}
              compact
            />
            <PillButton
              label="稍后读"
              onPress={() => savedSubView.set("read_later")}
              palette={palette()}
              variant={savedSubView() === "read_later" ? "active" : "secondary"}
              compact
            />
            <PillButton
              label="高亮"
              onPress={() => savedSubView.set("highlights")}
              palette={palette()}
              variant={savedSubView() === "highlights" ? "active" : "secondary"}
              compact
            />
          </View>
          {savedSubView() === "highlights"
            ? highlightsNode(24)
            : listNode({ fullWidth: true, bottomInset: 24, mobileNative: false })}
        </View>
      );
    }
    return listNode({ fullWidth: true, bottomInset: 24, mobileNative: false });
  };

  return (
    <View
      class={`w-full min-w-0 flex-1 overflow-hidden ${
        isMobileOS ? "" : "pt-[env(safe-area-inset-top)]"
      } pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]`}
      style={{ backgroundColor: palette().background }}
      onKeyDown={handleKeyDown}
    >
      {snapshot().isRefreshing || refreshNotice() ? (
        <View
          role="status"
          accessibilityLiveRegion="polite"
          class="w-full min-w-0 flex-row items-center justify-between gap-2 border-b px-4 py-1.5"
          style={{
            backgroundColor: snapshot().isRefreshing
              ? palette().accentSoft
              : palette().surface,
            borderColor: palette().border,
          }}
        >
          <Text
            class="min-w-0 flex-1 text-xs font-medium"
            style={{
              color: snapshot().isRefreshing ? palette().accent : palette().mutedForeground,
              numberOfLines: 1,
              textOverflow: "ellipsis",
            }}
          >
            {snapshot().isRefreshing ? "正在同步订阅源…" : refreshNotice()}
          </Text>
          {!snapshot().isRefreshing && refreshNotice() ? (
            <View class="shrink-0 flex-row items-center gap-1">
              <PillButton
                label="重试"
                onPress={() => void runRefresh()}
                palette={palette()}
                variant="ghost"
                compact
              />
              <PillButton
                label="忽略"
                onPress={() => refreshNotice.set(null)}
                palette={palette()}
                variant="ghost"
                compact
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {layout() === "desktop" ? (
        <View class="w-full min-w-0 flex-1 flex-row overflow-hidden">
          {sidebarNode(false)}
          {isHighlightsScreen() ? (
            highlightsNode(32)
          ) : (
            <>
              {listNode({ fullWidth: false })}
              {readerNode()}
            </>
          )}
        </View>
      ) : layout() === "tablet" ? (
        <View class="w-full min-w-0 flex-1 flex-row overflow-hidden">
          {isHighlightsScreen() ? (
            <View class="min-w-0 flex-1 overflow-hidden">
              <View
                class="w-full min-w-0 flex-row items-center gap-2 border-b px-4 py-2.5"
                style={{
                  backgroundColor: palette().surface,
                  borderColor: palette().border,
                }}
              >
                <PillButton
                  label="导航"
                  onPress={() => modal.set("drawer")}
                  palette={palette()}
                  compact
                />
              </View>
              {highlightsNode(32)}
            </View>
          ) : (
            <>
              {listNode({ fullWidth: false, onOpenMenu: () => modal.set("drawer") })}
              {readerNode()}
            </>
          )}
        </View>
      ) : (
        <View class="w-full min-w-0 flex-1 flex-col overflow-hidden">
          <View class="w-full min-w-0 flex-1 overflow-hidden">
            {isMobileOS && storeReady() ? (
              <NavStack
                state={mobileNav}
                class="w-full min-w-0 flex-1 overflow-hidden"
                testID="mobile-navigation"
                onChange={({ routes }) => {
                  const top = routes[routes.length - 1];
                  if (top?.type === "tab") selectedArticleId.set(null);
                }}
              >
                {(route) => <MobileRoutePage route={route} />}
              </NavStack>
            ) : !isMobileOS || storeReady() ? (
              legacyMobileContent()
            ) : (
              <View class="flex-1 items-center justify-center">
                <Text style={{ color: palette().mutedForeground }}>正在准备文章…</Text>
              </View>
            )}
          </View>

          {isMobileOS ? (
            <TabBar
              items={MOBILE_TABS.map((t) => ({
                title: t.title,
                icon: <Icon symbol={t.symbol} />,
                selectedIcon: <Icon symbol={t.selectedSymbol} />,
              }))}
              selectedIndex={mobileTabIndex()}
              hidden={mobileNav.routes().length > 1}
              onChange={({ index }) => {
                const target = MOBILE_TABS[index];
                if (target) onMobileTabSelect(target.id);
              }}
            />
          ) : mobileNav.routes().length === 1 ? (
            <View
              class="w-full min-w-0 flex-row items-center justify-around overflow-hidden border-t px-2 py-2"
              style={{
                backgroundColor: palette().surface,
                borderColor: palette().border,
              }}
            >
              <Each of={MOBILE_TABS} key={(t) => t.id}>
                {(t) => {
                  const active = () => mobileTab() === t().id;
                  return (
                    <View
                      role="button"
                      accessibilityLabel={t().title}
                      onPress={() => onMobileTabSelect(t().id)}
                      class="min-h-10 min-w-0 flex-1 items-center justify-center rounded-full px-2 py-1"
                      style={{
                        backgroundColor: active() ? palette().accentSoft : "transparent",
                      }}
                    >
                      <Text
                        class={active() ? "text-xs font-semibold" : "text-xs font-medium"}
                        style={{
                          color: active() ? palette().accent : palette().mutedForeground,
                        }}
                      >
                        {t().title}
                      </Text>
                    </View>
                  );
                }}
              </Each>
            </View>
          ) : null}
        </View>
      )}

      {/* Overlays / Modals */}
      {modal() === "drawer" ? (
        <View
          class="absolute inset-0 flex-row"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.38)" }}
        >
          {sidebarNode(false)}
          <View
            role="button"
            accessibilityLabel="关闭导航抽屉"
            class="flex-1"
            onPress={() => modal.set("none")}
          />
        </View>
      ) : null}
      {modal() === "add_feed" ? (
        <AddFeedModal
          palette={palette()}
          sheet={isMobileOS}
          folders={snapshot().folders}
          onDiscover={(url) => props.store.discoverFeeds(url)}
          onAdd={async (input) => {
            await props.store.addFeed(input);
          }}
          onClose={() => modal.set("none")}
        />
      ) : null}
      {modal() === "opml" ? (
        <OpmlModal
          palette={palette()}
          sheet={isMobileOS}
          exportXml={props.store.exportOpml()}
          onImport={async (xml) => {
            const res = await props.store.importOpml(xml);
            return `已导入 ${res.feedsAdded} 个订阅，跳过 ${res.feedsSkipped} 个。`;
          }}
          onClose={() => modal.set("none")}
        />
      ) : null}
      {modal() === "rules" ? (
        <RulesModal
          palette={palette()}
          sheet={isMobileOS}
          rules={snapshot().rules}
          onAddRule={async (input) => {
            await props.store.addRule(input);
          }}
          onToggleRule={(id, enabled) => props.store.updateRule(id, { enabled })}
          onRemoveRule={(id) => props.store.removeRule(id)}
          onClose={() => modal.set("none")}
        />
      ) : null}
      {modal() === "shortcuts" ? (
        <ShortcutsModal palette={palette()} onClose={() => modal.set("none")} />
      ) : null}
    </View>
  );
}
