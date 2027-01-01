import { Scroll, signal, Text, View } from "nsh";
import { Input, Sheet } from "nsh/base";
import type {
  DiscoveredFeed,
  FilterRule,
  FilterRuleAction,
  FilterRuleTarget,
  Folder,
  ThemePalette,
} from "../core/index.ts";
import { PillButton } from "./components.tsx";

function ModalFrame(props: {
  title: string;
  palette: ThemePalette;
  onClose: () => void;
  sheet?: boolean;
  children: Parameters<typeof View>[0]["children"];
}) {
  const panel = (
    <View
      class="w-full max-w-lg overflow-hidden rounded-2xl border"
      style={{
        backgroundColor: props.palette.surface,
        borderColor: props.palette.border,
        maxHeight: "86%",
        boxShadow: "0 18px 48px rgba(0, 0, 0, 0.22)",
      }}
    >
      <View
        class="flex-row items-center justify-between border-b px-5 py-3.5"
        style={{ borderColor: props.palette.border }}
      >
        <Text class="text-base font-bold" style={{ color: props.palette.foreground }}>
          {props.title}
        </Text>
        <PillButton
          label="关闭"
          onPress={props.onClose}
          palette={props.palette}
          variant="ghost"
          compact
        />
      </View>
      <Scroll>
        <View class="gap-4 p-5">{props.children}</View>
      </Scroll>
    </View>
  );

  if (props.sheet) {
    return (
      <Sheet
        open={true}
        detents={["medium", "large"]}
        defaultDetent="medium"
        closeOnSwipe={true}
        grabber={true}
        accessibilityLabel={props.title}
        popupStyle={{ backgroundColor: props.palette.surface }}
        onOpenChange={({ open }) => {
          if (!open) props.onClose();
        }}
      >
        {panel}
      </Sheet>
    );
  }

  return (
    <View
      class="absolute inset-0 items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
    >
      {panel}
    </View>
  );
}

export function AddFeedModal(props: {
  palette: ThemePalette;
  sheet?: boolean;
  folders: Folder[];
  onDiscover: (url: string) => Promise<DiscoveredFeed[]>;
  onAdd: (input: { url: string; folderId: string | null; title?: string }) => Promise<void>;
  onClose: () => void;
}) {
  const url = signal("");
  const title = signal("");
  const folderId = signal<string | null>(props.folders[0]?.id ?? null);
  const discovered = signal<DiscoveredFeed[]>([]);
  const status = signal("");
  const busy = signal(false);

  async function discover() {
    if (!url().trim()) return;
    busy.set(true);
    status.set("");
    try {
      const found = await props.onDiscover(url().trim());
      discovered.set(found);
      if (found.length === 0) status.set("未自动发现订阅源，可直接点击添加。");
    } catch (error) {
      status.set(error instanceof Error ? error.message : "自动发现失败");
    } finally {
      busy.set(false);
    }
  }

  async function submit(targetUrl = url().trim(), targetTitle = title().trim()) {
    if (!targetUrl) {
      status.set("请输入 RSS / Atom / 博客地址");
      return;
    }
    busy.set(true);
    status.set("");
    try {
      await props.onAdd({
        url: targetUrl,
        folderId: folderId(),
        title: targetTitle || undefined,
      });
      props.onClose();
    } catch (error) {
      status.set(error instanceof Error ? error.message : "添加订阅失败");
    } finally {
      busy.set(false);
    }
  }

  return (
    <ModalFrame
      title="添加订阅源"
      palette={props.palette}
      onClose={props.onClose}
      sheet={props.sheet}
    >
      <View class="gap-2">
        <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
          RSS / JSON Feed 地址或任意博客首页（支持自动发现）
        </Text>
        <Input
          accessibilityLabel="订阅源地址"
          placeholder="https://example.com 或 https://example.com/feed.xml"
          value={url()}
          onChange={(e) => url.set(e.value)}
          class="min-h-10 rounded-xl border px-3 text-sm"
          style={{
            backgroundColor: props.palette.background,
            borderColor: props.palette.border,
            color: props.palette.foreground,
          }}
        />
      </View>

      <View class="gap-2">
        <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
          自定义名称（可选）
        </Text>
        <Input
          accessibilityLabel="订阅源名称"
          placeholder="留空则使用源默认标题"
          value={title()}
          onChange={(e) => title.set(e.value)}
          class="min-h-10 rounded-xl border px-3 text-sm"
          style={{
            backgroundColor: props.palette.background,
            borderColor: props.palette.border,
            color: props.palette.foreground,
          }}
        />
      </View>

      <View class="gap-2">
        <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
          放入文件夹
        </Text>
        <View class="flex-row flex-wrap gap-1.5">
          <Each of={props.folders} key={(f) => f.id}>
            {(f) => (
              <PillButton
                label={f().name}
                onPress={() => folderId.set(f().id)}
                palette={props.palette}
                variant={folderId() === f().id ? "active" : "secondary"}
                compact
              />
            )}
          </Each>
          <PillButton
            label="未分类"
            onPress={() => folderId.set(null)}
            palette={props.palette}
            variant={folderId() === null ? "active" : "secondary"}
            compact
          />
        </View>
      </View>

      {discovered().length > 0 ? (
        <View class="gap-2">
          <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
            自动发现的订阅源
          </Text>
          <Each of={discovered()} key={(d) => d.url}>
            {(d) => (
              <View
                class="flex-row items-center justify-between gap-2 rounded-xl border px-3 py-2"
                style={{
                  backgroundColor: props.palette.background,
                  borderColor: props.palette.border,
                }}
              >
                <View class="min-w-0 flex-1">
                  <Text
                    class="text-sm font-medium"
                    style={{
                      color: props.palette.foreground,
                      numberOfLines: 1,
                      textOverflow: "ellipsis",
                    }}
                  >
                    {d().title ?? d().url}
                  </Text>
                  <Text
                    class="text-xs"
                    style={{
                      color: props.palette.mutedForeground,
                      numberOfLines: 1,
                      textOverflow: "ellipsis",
                    }}
                  >
                    {d().url}
                  </Text>
                </View>
                <PillButton
                  label="订阅"
                  onPress={() => void submit(d().url, d().title ?? "")}
                  palette={props.palette}
                  variant="primary"
                  compact
                />
              </View>
            )}
          </Each>
        </View>
      ) : null}

      {status() ? (
        <Text class="text-xs" style={{ color: "#DC2626" }}>
          {status()}
        </Text>
      ) : null}

      <View class="flex-row justify-end gap-2">
        <PillButton
          label={busy() ? "探测中…" : "自动发现"}
          onPress={() => void discover()}
          palette={props.palette}
          disabled={busy()}
        />
        <PillButton
          label={busy() ? "添加中…" : "直接添加"}
          onPress={() => void submit()}
          palette={props.palette}
          variant="primary"
          disabled={busy()}
        />
      </View>
    </ModalFrame>
  );
}

export function OpmlModal(props: {
  palette: ThemePalette;
  sheet?: boolean;
  exportXml: string;
  onImport: (xml: string) => Promise<string>;
  onClose: () => void;
}) {
  const xml = signal("");
  const message = signal("");

  async function doImport() {
    if (!xml().trim()) {
      message.set("请粘贴 OPML 2.0 XML 内容");
      return;
    }
    try {
      const summary = await props.onImport(xml().trim());
      message.set(summary);
      xml.set("");
    } catch (error) {
      message.set(error instanceof Error ? error.message : "导入失败");
    }
  }

  return (
    <ModalFrame
      title="OPML 2.0 导入与导出"
      palette={props.palette}
      onClose={props.onClose}
      sheet={props.sheet}
    >
      <View class="gap-2">
        <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
          导入 OPML XML
        </Text>
        <Input
          accessibilityLabel="OPML 导入内容"
          placeholder='<opml version="2.0">...</opml>'
          value={xml()}
          onChange={(e) => xml.set(e.value)}
          multiline
          class="min-h-24 rounded-xl border p-3 text-xs"
          style={{
            backgroundColor: props.palette.background,
            borderColor: props.palette.border,
            color: props.palette.foreground,
          }}
        />
        <View class="flex-row items-center justify-between gap-2">
          <Text class="text-xs" style={{ color: props.palette.accent }}>
            {message()}
          </Text>
          <PillButton
            label="导入订阅"
            onPress={() => void doImport()}
            palette={props.palette}
            variant="primary"
            compact
          />
        </View>
      </View>

      <View class="gap-2">
        <Text class="text-xs font-semibold" style={{ color: props.palette.mutedForeground }}>
          当前导出内容（可全选复制带走所有订阅）
        </Text>
        <View
          class="rounded-xl border p-3"
          style={{
            backgroundColor: props.palette.background,
            borderColor: props.palette.border,
          }}
        >
          <Text class="text-[11px] leading-relaxed" style={{ color: props.palette.foreground }}>
            {props.exportXml}
          </Text>
        </View>
      </View>
    </ModalFrame>
  );
}

const ACTION_OPTIONS: Array<{ id: FilterRuleAction; label: string }> = [
  { id: "mute", label: "静音降噪" },
  { id: "highlight", label: "高亮加权" },
  { id: "star", label: "自动星标" },
];
const TARGET_OPTIONS: Array<{ id: FilterRuleTarget; label: string }> = [
  { id: "any", label: "全部" },
  { id: "title", label: "标题" },
  { id: "content", label: "正文" },
  { id: "author", label: "作者" },
];

export function RulesModal(props: {
  palette: ThemePalette;
  sheet?: boolean;
  rules: FilterRule[];
  onAddRule: (input: Omit<FilterRule, "id" | "createdAt">) => Promise<void>;
  onToggleRule: (id: string, enabled: boolean) => Promise<void>;
  onRemoveRule: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const name = signal("");
  const pattern = signal("");
  const action = signal<FilterRuleAction>("mute");
  const target = signal<FilterRuleTarget>("title");
  const isRegex = signal(false);

  async function add() {
    if (!pattern().trim()) return;
    await props.onAddRule({
      name: name().trim() || pattern().trim(),
      pattern: pattern().trim(),
      isRegex: isRegex(),
      action: action(),
      target: target(),
      enabled: true,
    });
    name.set("");
    pattern.set("");
  }

  return (
    <ModalFrame
      title="静音与加权规则"
      palette={props.palette}
      onClose={props.onClose}
      sheet={props.sheet}
    >
      <View
        class="gap-2.5 rounded-xl border p-3.5"
        style={{
          backgroundColor: props.palette.background,
          borderColor: props.palette.border,
        }}
      >
        <Input
          accessibilityLabel="规则名称"
          placeholder="规则名称（例如：屏蔽广告）"
          value={name()}
          onChange={(e) => name.set(e.value)}
          class="min-h-9 rounded-lg border px-3 text-sm"
          style={{
            backgroundColor: props.palette.surface,
            borderColor: props.palette.border,
            color: props.palette.foreground,
          }}
        />
        <Input
          accessibilityLabel="匹配关键词"
          placeholder="关键词或正则，例如：[推广]"
          value={pattern()}
          onChange={(e) => pattern.set(e.value)}
          class="min-h-9 rounded-lg border px-3 text-sm"
          style={{
            backgroundColor: props.palette.surface,
            borderColor: props.palette.border,
            color: props.palette.foreground,
          }}
        />
        <View class="flex-row flex-wrap gap-1.5">
          <Each of={ACTION_OPTIONS} key={(o) => o.id}>
            {(o) => (
              <PillButton
                label={o().label}
                onPress={() => action.set(o().id)}
                palette={props.palette}
                variant={action() === o().id ? "active" : "secondary"}
                compact
              />
            )}
          </Each>
        </View>
        <View class="flex-row flex-wrap items-center justify-between gap-2">
          <View class="flex-row flex-wrap gap-1">
            <Each of={TARGET_OPTIONS} key={(t) => t.id}>
              {(t) => (
                <PillButton
                  label={t().label}
                  onPress={() => target.set(t().id)}
                  palette={props.palette}
                  variant={target() === t().id ? "active" : "ghost"}
                  compact
                />
              )}
            </Each>
            <PillButton
              label={isRegex() ? "正则 ✓" : "正则"}
              onPress={() => isRegex.update((v) => !v)}
              palette={props.palette}
              variant={isRegex() ? "active" : "ghost"}
              compact
            />
          </View>
          <PillButton
            label="添加规则"
            onPress={() => void add()}
            palette={props.palette}
            variant="primary"
            compact
          />
        </View>
      </View>

      <View class="gap-2">
        <Each of={props.rules} key={(r) => r.id}>
          {(r) => (
            <View
              class="flex-row items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
              style={{
                backgroundColor: props.palette.background,
                borderColor: props.palette.border,
              }}
            >
              <View class="min-w-0 flex-1 gap-0.5">
                <Text
                  class="text-sm font-semibold"
                  style={{ color: props.palette.foreground }}
                >
                  {r().name}
                </Text>
                <Text class="text-xs" style={{ color: props.palette.mutedForeground }}>
                  {r().action === "mute"
                    ? "静音"
                    : r().action === "highlight"
                      ? "加权"
                      : "星标"}{" "}
                  · {r().target} · {r().pattern}
                </Text>
              </View>
              <View class="flex-row items-center gap-1">
                <PillButton
                  label={r().enabled ? "已启用" : "已停用"}
                  onPress={() => void props.onToggleRule(r().id, !r().enabled)}
                  palette={props.palette}
                  variant={r().enabled ? "active" : "secondary"}
                  compact
                />
                <PillButton
                  label="删除"
                  onPress={() => void props.onRemoveRule(r().id)}
                  palette={props.palette}
                  variant="danger"
                  compact
                />
              </View>
            </View>
          )}
        </Each>
      </View>
    </ModalFrame>
  );
}
