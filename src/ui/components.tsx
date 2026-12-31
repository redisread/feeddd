import { Text, View } from "nsh";
import type { FeedHealth, ThemePalette } from "../core/index.ts";
import { isIOS } from "./format.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "active";

export function PillButton(props: {
  label: string;
  onPress: () => void;
  palette: ThemePalette;
  variant?: ButtonVariant;
  disabled?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const variant = () => props.variant ?? "secondary";
  const isDisabled = () => props.disabled ?? false;

  const colors = () => {
    const p = props.palette;
    const v = variant();
    if (isDisabled()) {
      return { bg: p.surface, border: p.border, text: p.mutedForeground, glass: false };
    }
    if (v === "primary") {
      return { bg: p.accent, border: p.accent, text: "#FFFFFF", glass: isIOS };
    }
    if (v === "active") {
      return { bg: p.accentSoft, border: p.accent, text: p.accent, glass: isIOS };
    }
    if (v === "danger") {
      return { bg: "rgba(220, 38, 38, 0.12)", border: "rgba(220, 38, 38, 0.35)", text: "#DC2626", glass: isIOS };
    }
    if (v === "ghost") {
      return { bg: "transparent", border: "transparent", text: p.mutedForeground, glass: false };
    }
    return { bg: p.surface, border: p.border, text: p.foreground, glass: isIOS };
  };

  return (
    <View
      role="button"
      testID={props.testID}
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ disabled: isDisabled(), pressed: variant() === "active" }}
      onPress={() => {
        if (!isDisabled()) props.onPress();
      }}
      class={`items-center justify-center rounded-full border ${
        props.compact ? "min-h-8 px-2.5 py-1" : "min-h-9 px-3.5 py-1.5"
      }`}
      style={{
        backgroundColor: colors().glass ? undefined : colors().bg,
        borderColor: colors().border,
        borderCurve: "continuous",
        opacity: isDisabled() ? 0.55 : 1,
        ...(colors().glass
          ? {
              glassEffect: "regular interactive" as const,
              glassTintColor: colors().bg,
              backdropFilter: "blur(18px)",
            }
          : {}),
      }}
    >
      <Text
        class={props.compact ? "text-xs font-medium" : "text-sm font-medium"}
        style={{ color: colors().text }}
      >
        {props.label}
      </Text>
    </View>
  );
}

export function CountBadge(props: { count: number; palette: ThemePalette; muted?: boolean }) {
  if (props.count <= 0) return null;
  return (
    <View
      class="min-w-5 items-center justify-center rounded-full px-1.5 py-0.5"
      style={{
        backgroundColor: props.muted ? "transparent" : props.palette.accentSoft,
      }}
    >
      <Text
        class="text-xs font-semibold"
        style={{
          color: props.muted ? props.palette.mutedForeground : props.palette.accent,
        }}
      >
        {props.count > 99 ? "99+" : String(props.count)}
      </Text>
    </View>
  );
}

export function HealthDot(props: { health: FeedHealth; palette: ThemePalette }) {
  const color = () => {
    if (props.health === "error") return "#DC2626";
    if (props.health === "stale") return "#D97706";
    return props.palette.accent;
  };
  return (
    <View
      class="h-2 w-2 rounded-full"
      accessibilityLabel={
        props.health === "error" ? "抓取异常" : props.health === "stale" ? "较久未更新" : "正常"
      }
      style={{ backgroundColor: color() }}
    />
  );
}

export function EmptyState(props: {
  title: string;
  description: string;
  palette: ThemePalette;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View class="flex-1 items-center justify-center gap-3 px-6 py-12">
      <Text class="text-lg font-semibold" style={{ color: props.palette.foreground }}>
        {props.title}
      </Text>
      <Text class="text-center text-sm" style={{ color: props.palette.mutedForeground }}>
        {props.description}
      </Text>
      {props.actionLabel && props.onAction ? (
        <View class="pt-1">
          <PillButton
            label={props.actionLabel}
            onPress={props.onAction}
            palette={props.palette}
            variant="primary"
          />
        </View>
      ) : null}
    </View>
  );
}
