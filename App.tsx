import { mount, Storage } from "nsh";
import {
  createFeedddStore,
  createHttpFetcher,
  STARTER_FEEDS,
} from "./src/core/index.ts";
import { FeedddApp } from "./src/ui/feeddd-app.tsx";
import { isWeb } from "./src/ui/format.ts";

const baseFetcher = createHttpFetcher({
  proxyUrl: isWeb ? "/api/fetch" : undefined,
});

const store = createFeedddStore({
  storage: {
    getItem: (key) => Storage.getItem(key),
    setItem: (key, value) => Storage.setItem(key, value),
    removeItem: (key) => Storage.removeItem(key),
  },
  fetcher: {
    get(url, headers) {
      const overrideProxy = store.getSnapshot().prefs.webProxyUrl?.trim();
      if (isWeb && overrideProxy) {
        return createHttpFetcher({ proxyUrl: overrideProxy }).get(url, headers);
      }
      return baseFetcher.get(url, headers);
    },
  },
});

function App() {
  return <FeedddApp store={store} starterPack={STARTER_FEEDS} autoRefreshOnEmpty />;
}

mount(App);
