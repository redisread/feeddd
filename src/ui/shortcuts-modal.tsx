import { Text, View } from "nsh";
import type { ThemePalette } from "../core/index.ts";
import { PillButton } from "./components.tsx";

const SHORTCUTS = [
  ["j / k", "下一篇 / 上一篇"],
  ["m", "切换已读 / 未读"],
  ["s", "星标 / 取消星标"],
  ["l", "加入 / 移除稍后读"],
  ["f", "一键提取全文"],
  ["v", "在浏览器打开原文"],
  ["r", "刷新全部订阅源"],
  ["Shift + A", "当前视图全部标为已读"],
  ["Esc", "关闭弹窗或返回列表"],
  ["?", "打开 / 关闭快捷键面板"],
] as const;

export function ShortcutsModal(props: { palette: ThemePalette; onClose: () => void }) {
  return (
    <View
      class="absolute inset-0 items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
    >
      <View
        class="w-full max-w-md gap-3 rounded-2xl border p-5"
        style={{
          backgroundColor: props.palette.surface,
          borderColor: props.palette.border,
          boxShadow: "0 18px 48px rgba(0, 0, 0, 0.22)",
        }}
      >
        <View class="flex-row items-center justify-between">
          <Text class="text-base font-bold" style={{ color: props.palette.foreground }}>
            键盘快捷键
          </Text>
          <PillButton
            label="关闭"
            onPress={props.onClose}
            palette={props.palette}
            variant="ghost"
            compact
          />
        </View>
        <View class="gap-2">
          <Each of={SHORTCUTS} key={([k]) => k}>
            {(entry) => (
              <View
                class="flex-row items-center justify-between border-b py-1.5"
                style={{ borderColor: props.palette.border }}
              >
                <Text
                  class="rounded-md px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: props.palette.accentSoft,
                    color: props.palette.accent,
                  }}
                >
                  {entry()[0]}
                </Text>
                <Text class="text-sm" style={{ color: props.palette.foreground }}>
                  {entry()[1]}
                </Text>
              </View>
            )}
          </Each>
        </View>
      </View>
    </View>
  );
}
