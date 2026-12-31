import { mount, Text, View } from "nsh";
import { DEFAULT_READER_PREFS, READER_THEMES } from "./src/core/index.ts";

function App() {
  const palette = READER_THEMES[DEFAULT_READER_PREFS.theme];
  return (
    <View
      class="flex-1 items-center justify-center gap-3 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
      style={{ backgroundColor: palette.background }}
    >
      <Text class="text-3xl font-semibold" style={{ color: palette.foreground }}>
        feeddd
      </Text>
      <Text class="text-base" style={{ color: palette.mutedForeground }}>
        Calm, fast, local-first RSS reader.
      </Text>
    </View>
  );
}

mount(App);
