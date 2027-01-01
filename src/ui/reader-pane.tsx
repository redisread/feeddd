import { Image, openUrl, Scroll, signal, Text, View } from "nsh";
import { Input, Sheet } from "nsh/base";
import { Haptics, Icon } from "nsh/mobile";
import {
  type Article,
  type Feed,
  type Highlight,
  READER_THEMES,
  type ReaderBlock,
  type ReaderFontFamily,
  type ReaderPrefs,
  type ReaderTheme,
  type ThemePalette,
} from "../core/index.ts";
import { EmptyState, PillButton } from "./components.tsx";
import {
  FONT_FAMILIES,
  FONT_LABELS,
  formatFullDate,
  HIGHLIGHT_COLORS,
  isIOS,
  isMobileOS,
} from "./format.ts";

const THEME_ORDER: ReaderTheme[] = ["paper", "sepia", "ink", "oled"];
const FONT_ORDER: ReaderFontFamily[] = ["serif", "sans", "mono"];
const HL_COLOR_ORDER: Highlight["color"][] = ["yellow", "teal", "coral", "slate"];

export function ReaderPane(props: {
  article: Article | undefined;
  feed: Feed | undefined;
  highlights: Highlight[];
  prefs: ReaderPrefs;
  palette: ThemePalette;
  hasPrev: boolean;
  hasNext: boolean;
  isFetchingFullText: boolean;
  fullTextError?: string | null;
  onBack?: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleRead: () => void;
  onToggleStar: () => void;
  onToggleReadLater: () => void;
  onFetchFullText: () => void;
  onUpdatePrefs: (patch: Partial<ReaderPrefs>) => void;
  onAddHighlight: (input: {
    blockId?: string;
    quote: string;
    note?: string;
    color: Highlight["color"];
  }) => void;
  onRemoveHighlight: (id: string) => void;
  bottomInset?: number;
  nativeNavigation?: boolean;
}) {
  const showTypography = signal(false);
  const activeBlockId = signal<string | null>(null);
  const noteDraft = signal("");
  const highlightColor = signal<Highlight["color"]>("yellow");

  const blocks = (): ReaderBlock[] => {
    const a = props.article;
    if (!a) return [];
    return a.fullTextBlocks?.length ? a.fullTextBlocks : a.blocks;
  };

  const highlightForBlock = (blockId: string) =>
    props.highlights.find((h) => h.blockId === blockId);

  const fontFamily = () => FONT_FAMILIES[props.prefs.fontFamily];

  function saveHighlight(block: ReaderBlock & { text: string }) {
    props.onAddHighlight({
      blockId: block.id,
      quote: block.text,
      note: noteDraft().trim() || undefined,
      color: highlightColor(),
    });
    activeBlockId.set(null);
    noteDraft.set("");
  }

  const nativeAction = (
    symbol: string,
    label: string,
    onPress: () => void,
    disabled = false,
    active = false,
  ) => (
    <View
      role="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      onPress={() => {
        if (!disabled) {
          Haptics.selection();
          onPress();
        }
      }}
      class="h-9 w-9 items-center justify-center rounded-full"
      style={{
        opacity: disabled ? 0.4 : 1,
        glassEffect: "regular interactive",
        glassTintColor: active ? props.palette.accentSoft : props.palette.surface,
        backdropFilter: "blur(18px)",
      }}
    >
      <Text style={{ color: active ? props.palette.accent : props.palette.foreground }}>
        <Icon symbol={symbol} />
      </Text>
    </View>
  );

  return (
    <View class="relative w-full min-w-0 flex-1 overflow-hidden" style={{ backgroundColor: props.palette.background }}>
      {/* Desktop and Web keep a fallback toolbar. iOS uses the native NavPage bar. */}
      {!props.nativeNavigation || !isIOS ? (
        <View
          class="flex-row flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{
          backgroundColor: props.palette.surface,
          borderColor: props.palette.border,
        }}
      >
        <View class="flex-row items-center gap-1.5">
          {props.onBack ? (
            <PillButton
              label="返回"
              onPress={props.onBack}
              palette={props.palette}
              compact
            />
          ) : null}
          {props.article ? (
            <>
              <PillButton
                label={props.isFetchingFullText ? "提取中…" : props.article.fullTextBlocks ? "已抓全文" : "全文"}
                accessibilityLabel="一键提取全文"
                onPress={props.onFetchFullText}
                palette={props.palette}
                variant={props.article.fullTextBlocks ? "active" : "secondary"}
                compact
                disabled={props.isFetchingFullText}
              />
              <PillButton
                label={props.article.isStarred ? "已星标" : "星标"}
                onPress={props.onToggleStar}
                palette={props.palette}
                variant={props.article.isStarred ? "active" : "secondary"}
                compact
              />
              <PillButton
                label={props.article.isReadLater ? "稍后读" : "稍后"}
                onPress={props.onToggleReadLater}
                palette={props.palette}
                variant={props.article.isReadLater ? "active" : "secondary"}
                compact
              />
              <PillButton
                label={props.article.isRead ? "未读" : "已读"}
                accessibilityLabel={props.article.isRead ? "标为未读" : "标为已读"}
                onPress={props.onToggleRead}
                palette={props.palette}
                compact
              />
            </>
          ) : null}
        </View>

        <View class="flex-row items-center gap-1.5">
          {props.article ? (
            <PillButton
              label="原文"
              accessibilityLabel="在浏览器打开原文"
              onPress={() => {
                const url = props.article?.url;
                if (url) void openUrl(url);
              }}
              palette={props.palette}
              variant="ghost"
              compact
            />
          ) : null}
          <PillButton
            label="AA"
            accessibilityLabel="排版与主题设置"
            onPress={() => showTypography.update((v) => !v)}
            palette={props.palette}
            variant={showTypography() ? "active" : "secondary"}
            compact
          />
        </View>
        </View>
      ) : null}

      {/* Collapsible Typography & Theme bar */}
      {showTypography() && (!props.nativeNavigation || !isMobileOS) ? (
        <View
          class="gap-3 border-b px-4 py-3"
          style={{
            backgroundColor: props.palette.surface,
            borderColor: props.palette.border,
          }}
        >
          <View class="flex-row flex-wrap items-center gap-2">
            <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
              主题
            </Text>
            <Each of={THEME_ORDER} key={(id) => id}>
              {(themeId) => {
                const t = READER_THEMES[themeId()];
                const active = () => props.prefs.theme === themeId();
                return (
                  <PillButton
                    label={t.label}
                    onPress={() => props.onUpdatePrefs({ theme: themeId() })}
                    palette={props.palette}
                    variant={active() ? "active" : "secondary"}
                    compact
                  />
                );
              }}
            </Each>
          </View>

          <View class="flex-row flex-wrap items-center gap-2">
            <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
              字体
            </Text>
            <Each of={FONT_ORDER} key={(id) => id}>
              {(font) => (
                <PillButton
                  label={FONT_LABELS[font()]}
                  onPress={() => props.onUpdatePrefs({ fontFamily: font() })}
                  palette={props.palette}
                  variant={props.prefs.fontFamily === font() ? "active" : "secondary"}
                  compact
                />
              )}
            </Each>
            <Text class="pl-2 text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
              字号 {props.prefs.fontSize}
            </Text>
            <PillButton
              label="A-"
              onPress={() =>
                props.onUpdatePrefs({ fontSize: Math.max(14, props.prefs.fontSize - 1) })
              }
              palette={props.palette}
              compact
            />
            <PillButton
              label="A+"
              onPress={() =>
                props.onUpdatePrefs({ fontSize: Math.min(24, props.prefs.fontSize + 1) })
              }
              palette={props.palette}
              compact
            />
          </View>

          <View class="flex-row flex-wrap items-center gap-2">
            <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
              行距
            </Text>
            <PillButton
              label="紧凑"
              onPress={() => props.onUpdatePrefs({ lineHeight: 1.48 })}
              palette={props.palette}
              variant={props.prefs.lineHeight <= 1.52 ? "active" : "secondary"}
              compact
            />
            <PillButton
              label="舒适"
              onPress={() => props.onUpdatePrefs({ lineHeight: 1.68 })}
              palette={props.palette}
              variant={
                props.prefs.lineHeight > 1.52 && props.prefs.lineHeight < 1.8
                  ? "active"
                  : "secondary"
              }
              compact
            />
            <PillButton
              label="宽松"
              onPress={() => props.onUpdatePrefs({ lineHeight: 1.88 })}
              palette={props.palette}
              variant={props.prefs.lineHeight >= 1.8 ? "active" : "secondary"}
              compact
            />
            <PillButton
              label={props.prefs.showImages ? "隐藏配图" : "显示配图"}
              onPress={() => props.onUpdatePrefs({ showImages: !props.prefs.showImages })}
              palette={props.palette}
              variant="ghost"
              compact
            />
          </View>
        </View>
      ) : null}

      {!props.article ? (
        <EmptyState
          title="选择一篇文章开始阅读"
          description="支持 j / k 上下篇、f 一键提取全文、点击任意段落高亮与批注。"
          palette={props.palette}
        />
      ) : (
        <Scroll class="flex-1" contentInset={{ bottom: props.bottomInset ?? 40 }}>
          <View
            class="w-full self-center gap-5 px-6 py-8"
            style={{ maxWidth: props.prefs.contentWidth + 48 }}
          >
            {/* Header */}
            <View class="gap-3">
              <View class="flex-row flex-wrap items-center gap-2">
                <Text
                  class="text-xs font-semibold tracking-[0.04em]"
                  style={{ color: props.palette.accent }}
                >
                  {props.feed?.title ?? "RSS 订阅"}
                </Text>
                <Text class="text-xs" style={{ color: props.palette.mutedForeground }}>
                  {formatFullDate(props.article.publishedAt)}
                </Text>
                {props.prefs.showReadTime ? (
                  <Text class="text-xs" style={{ color: props.palette.mutedForeground }}>
                    预计 {props.article.readTimeMinutes} 分钟
                  </Text>
                ) : null}
                <Text
                  class="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: props.article.fullTextBlocks?.length
                      ? props.palette.accentSoft
                      : props.palette.surface,
                    color: props.article.fullTextBlocks?.length
                      ? props.palette.accent
                      : props.palette.mutedForeground,
                    borderColor: props.palette.border,
                  }}
                >
                  {props.article.fullTextBlocks?.length ? "已抓全文" : "源摘要"}
                </Text>
              </View>

              {props.fullTextError ? (
                <View
                  role="alert"
                  class="flex-row flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{
                    backgroundColor: "rgba(220, 38, 38, 0.08)",
                    borderColor: "rgba(220, 38, 38, 0.28)",
                  }}
                >
                  <Text class="flex-1 text-xs" style={{ color: "#DC2626" }}>
                    全文提取失败：{props.fullTextError}
                  </Text>
                  <PillButton
                    label="重试全文"
                    onPress={props.onFetchFullText}
                    palette={props.palette}
                    variant="danger"
                    compact
                  />
                </View>
              ) : null}

              <Text
                class="font-bold leading-tight tracking-[-0.02em]"
                style={{
                  color: props.palette.foreground,
                  fontFamily: fontFamily(),
                  fontSize: props.prefs.fontSize + 9,
                }}
              >
                {props.article.title}
              </Text>

              {props.article.author ? (
                <Text class="text-sm" style={{ color: props.palette.mutedForeground }}>
                  作者：{props.article.author}
                </Text>
              ) : null}

              <View
                class="h-px w-full"
                style={{ backgroundColor: props.palette.border }}
              />
            </View>

            {/* Body blocks */}
            <View class="gap-4">
              <Each of={blocks()} key={(b) => b.id}>
                {(block) => {
                  const b = block();
                  if (b.type === "heading") {
                    return (
                      <Text
                        class="pt-2 font-bold leading-snug"
                        style={{
                          color: props.palette.foreground,
                          fontFamily: fontFamily(),
                          fontSize:
                            b.level <= 2 ? props.prefs.fontSize + 4 : props.prefs.fontSize + 2,
                        }}
                      >
                        {b.text}
                      </Text>
                    );
                  }
                  if (b.type === "blockquote") {
                    const hl = () => highlightForBlock(b.id);
                    return (
                      <View class="gap-2">
                        <View
                          role="button"
                          onPress={() =>
                            activeBlockId.set(activeBlockId() === b.id ? null : b.id)
                          }
                          class="rounded-r-lg border-l-4 px-4 py-2.5"
                          style={{
                            borderColor: hl()
                              ? HIGHLIGHT_COLORS[hl()!.color].border
                              : props.palette.accent,
                            backgroundColor: hl()
                              ? HIGHLIGHT_COLORS[hl()!.color].bg
                              : props.palette.surface,
                          }}
                        >
                          <Text
                            style={{
                              color: props.palette.foreground,
                              fontFamily: fontFamily(),
                              fontSize: props.prefs.fontSize,
                              lineHeight: props.prefs.fontSize * props.prefs.lineHeight,
                            }}
                          >
                            {b.text}
                          </Text>
                        </View>
                        {activeBlockId() === b.id ? (
                          <HighlightComposer
                            palette={props.palette}
                            color={highlightColor()}
                            note={noteDraft()}
                            onChangeColor={(c) => highlightColor.set(c)}
                            onChangeNote={(n) => noteDraft.set(n)}
                            onSave={() => saveHighlight(b)}
                            onCancel={() => activeBlockId.set(null)}
                          />
                        ) : null}
                      </View>
                    );
                  }
                  if (b.type === "code") {
                    return (
                      <View
                        class="rounded-xl border px-4 py-3"
                        style={{
                          backgroundColor: props.palette.surface,
                          borderColor: props.palette.border,
                        }}
                      >
                        <Text
                          class="text-xs leading-relaxed"
                          style={{
                            color: props.palette.foreground,
                            fontFamily: FONT_FAMILIES.mono,
                          }}
                        >
                          {b.code}
                        </Text>
                      </View>
                    );
                  }
                  if (b.type === "list") {
                    return (
                      <View class="gap-2 pl-2">
                        <Each of={b.items} key={(_, i) => `${b.id}-${i}`}>
                          {(item, index) => (
                            <View class="flex-row items-start gap-2">
                              <Text
                                style={{
                                  color: props.palette.accent,
                                  fontSize: props.prefs.fontSize,
                                }}
                              >
                                {b.ordered ? `${index() + 1}.` : "•"}
                              </Text>
                              <Text
                                class="flex-1"
                                style={{
                                  color: props.palette.foreground,
                                  fontFamily: fontFamily(),
                                  fontSize: props.prefs.fontSize,
                                  lineHeight: props.prefs.fontSize * props.prefs.lineHeight,
                                }}
                              >
                                {item()}
                              </Text>
                            </View>
                          )}
                        </Each>
                      </View>
                    );
                  }
                  if (b.type === "image") {
                    if (!props.prefs.showImages) return null;
                    return (
                      <View class="gap-1.5">
                        <Image
                          src={b.url}
                          accessibilityLabel={b.alt ?? "文章配图"}
                          class="h-56 w-full rounded-xl"
                          style={{ objectFit: "cover" }}
                        />
                        {b.caption ? (
                          <Text
                            class="text-center text-xs"
                            style={{ color: props.palette.mutedForeground }}
                          >
                            {b.caption}
                          </Text>
                        ) : null}
                      </View>
                    );
                  }
                  if (b.type === "divider") {
                    return (
                      <View
                        class="my-2 h-px w-full"
                        style={{ backgroundColor: props.palette.border }}
                      />
                    );
                  }
                  // Paragraph (tap to highlight!)
                  const hl = () => highlightForBlock(b.id);
                  return (
                    <View class="gap-2">
                      <View
                        role="button"
                        accessibilityLabel="点击段落添加高亮批注"
                        onPress={() =>
                          activeBlockId.set(activeBlockId() === b.id ? null : b.id)
                        }
                        class="rounded-md px-1.5 py-0.5"
                        style={{
                          backgroundColor: hl()
                            ? HIGHLIGHT_COLORS[hl()!.color].bg
                            : "transparent",
                        }}
                      >
                        <Text
                          style={{
                            color: props.palette.foreground,
                            fontFamily: fontFamily(),
                            fontSize: props.prefs.fontSize,
                            lineHeight: props.prefs.fontSize * props.prefs.lineHeight,
                          }}
                        >
                          {b.text}
                        </Text>
                      </View>
                      {activeBlockId() === b.id ? (
                        <HighlightComposer
                          palette={props.palette}
                          color={highlightColor()}
                          note={noteDraft()}
                          onChangeColor={(c) => highlightColor.set(c)}
                          onChangeNote={(n) => noteDraft.set(n)}
                          onSave={() => saveHighlight(b)}
                          onCancel={() => activeBlockId.set(null)}
                        />
                      ) : null}
                    </View>
                  );
                }}
              </Each>
            </View>

            {/* Article highlights section */}
            {props.highlights.length > 0 ? (
              <View
                class="mt-4 gap-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: props.palette.surface,
                  borderColor: props.palette.border,
                }}
              >
                <Text
                  class="text-sm font-bold"
                  style={{ color: props.palette.foreground }}
                >
                  本文高亮（{props.highlights.length}）
                </Text>
                <Each of={props.highlights} key={(h) => h.id}>
                  {(h) => (
                    <View
                      class="gap-1.5 rounded-lg border-l-4 px-3 py-2"
                      style={{
                        borderColor: HIGHLIGHT_COLORS[h().color].border,
                        backgroundColor: HIGHLIGHT_COLORS[h().color].bg,
                      }}
                    >
                      <Text class="text-sm" style={{ color: props.palette.foreground }}>
                        {h().quote}
                      </Text>
                      {h().note ? (
                        <Text
                          class="text-xs"
                          style={{ color: props.palette.mutedForeground }}
                        >
                          批注：{h().note}
                        </Text>
                      ) : null}
                      <View class="flex-row justify-end">
                        <PillButton
                          label="删除"
                          onPress={() => props.onRemoveHighlight(h().id)}
                          palette={props.palette}
                          variant="ghost"
                          compact
                        />
                      </View>
                    </View>
                  )}
                </Each>
              </View>
            ) : (
              <Text
                class="pt-2 text-xs"
                style={{ color: props.palette.mutedForeground }}
              >
                提示：轻点任意段落或引用，即可快速高亮并记录批注。
              </Text>
            )}

            {/* Prev / Next footer */}
            <View
              class="mt-4 flex-row items-center justify-between gap-2 border-t pt-4"
              style={{ borderColor: props.palette.border }}
            >
              <PillButton
                label="← 上一篇"
                onPress={props.onPrev}
                palette={props.palette}
                disabled={!props.hasPrev}
              />
              <PillButton
                label="下一篇 →"
                onPress={props.onNext}
                palette={props.palette}
                variant="primary"
                disabled={!props.hasNext}
              />
            </View>
          </View>
        </Scroll>
      )}

      {props.nativeNavigation && isMobileOS && props.article ? (
        <View
          class="absolute bottom-4 left-0 right-0 flex-row items-center justify-center gap-1.5"
        >
          <View
            class="flex-row items-center gap-1.5 rounded-full p-1.5"
            style={{
              glassEffect: "regular interactive",
              glassTintColor: props.palette.surface,
              backdropFilter: "blur(22px)",
              boxShadow: "0 8px 24px rgba(0, 0, 0, 0.16)",
            }}
          >
            {nativeAction("chevron.left", "上一篇", props.onPrev, !props.hasPrev)}
            {nativeAction("chevron.right", "下一篇", props.onNext, !props.hasNext)}
            {nativeAction(
              props.article.isStarred ? "star.fill" : "star",
              props.article.isStarred ? "取消星标" : "星标",
              props.onToggleStar,
              false,
              props.article.isStarred,
            )}
            {nativeAction(
              props.article.isReadLater ? "clock.fill" : "clock",
              props.article.isReadLater ? "移出稍后读" : "稍后读",
              props.onToggleReadLater,
              false,
              props.article.isReadLater,
            )}
            {nativeAction(
              "doc.text.magnifyingglass",
              props.article.fullTextBlocks ? "已抓全文" : "一键提取全文",
              props.onFetchFullText,
              props.isFetchingFullText,
              Boolean(props.article.fullTextBlocks),
            )}
            {nativeAction("textformat.size", "排版与主题设置", () => showTypography.set(true))}
          </View>
        </View>
      ) : null}

      {props.nativeNavigation && isMobileOS ? (
        <Sheet
          open={showTypography()}
          onOpenChange={({ open }) => showTypography.set(open)}
          detents={["medium", "large"]}
          defaultDetent="medium"
          closeOnSwipe={true}
          grabber={true}
          accessibilityLabel="排版与主题设置"
          popupStyle={{ backgroundColor: props.palette.surface }}
        >
          <View class="gap-4 p-5">
            <Text class="text-lg font-bold" style={{ color: props.palette.foreground }}>
              排版与主题设置
            </Text>
            <View class="gap-2">
              <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
                阅读主题
              </Text>
              <View class="flex-row flex-wrap gap-1.5">
                <Each of={THEME_ORDER} key={(id) => id}>
                  {(themeId) => {
                    const theme = READER_THEMES[themeId()];
                    return (
                      <PillButton
                        label={theme.label}
                        onPress={() => props.onUpdatePrefs({ theme: themeId() })}
                        palette={props.palette}
                        variant={props.prefs.theme === themeId() ? "active" : "secondary"}
                        compact
                      />
                    );
                  }}
                </Each>
              </View>
            </View>
            <View class="gap-2">
              <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
                字体与字号
              </Text>
              <View class="flex-row flex-wrap items-center gap-1.5">
                <Each of={FONT_ORDER} key={(id) => id}>
                  {(font) => (
                    <PillButton
                      label={FONT_LABELS[font()]}
                      onPress={() => props.onUpdatePrefs({ fontFamily: font() })}
                      palette={props.palette}
                      variant={props.prefs.fontFamily === font() ? "active" : "secondary"}
                      compact
                    />
                  )}
                </Each>
                <PillButton
                  label="A-"
                  onPress={() => props.onUpdatePrefs({ fontSize: Math.max(14, props.prefs.fontSize - 1) })}
                  palette={props.palette}
                  compact
                />
                <PillButton
                  label="A+"
                  onPress={() => props.onUpdatePrefs({ fontSize: Math.min(24, props.prefs.fontSize + 1) })}
                  palette={props.palette}
                  compact
                />
              </View>
            </View>
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

function HighlightComposer(props: {
  palette: ThemePalette;
  color: Highlight["color"];
  note: string;
  onChangeColor: (c: Highlight["color"]) => void;
  onChangeNote: (n: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <View
      class="gap-2 rounded-xl border p-3"
      style={{
        backgroundColor: props.palette.surface,
        borderColor: props.palette.border,
      }}
    >
      <View class="flex-row flex-wrap items-center gap-1.5">
        <Each of={HL_COLOR_ORDER} key={(c) => c}>
          {(c) => (
            <PillButton
              label={HIGHLIGHT_COLORS[c()].label}
              onPress={() => props.onChangeColor(c())}
              palette={props.palette}
              variant={props.color === c() ? "active" : "secondary"}
              compact
            />
          )}
        </Each>
      </View>
      <Input
        accessibilityLabel="高亮批注"
        placeholder="添加一句想法（可选）…"
        value={props.note}
        onChange={(e) => props.onChangeNote(e.value)}
        class="min-h-9 rounded-lg border px-3 text-sm"
        style={{
          backgroundColor: props.palette.background,
          borderColor: props.palette.border,
          color: props.palette.foreground,
        }}
      />
      <View class="flex-row justify-end gap-2">
        <PillButton
          label="取消"
          onPress={props.onCancel}
          palette={props.palette}
          variant="ghost"
          compact
        />
        <PillButton
          label="保存高亮"
          onPress={props.onSave}
          palette={props.palette}
          variant="primary"
          compact
        />
      </View>
    </View>
  );
}
