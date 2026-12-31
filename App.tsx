import { mount } from "nsh";
import { createDemoStore } from "./src/ui/demo-store.ts";
import { FeedddApp } from "./src/ui/feeddd-app.tsx";

const store = createDemoStore();

function App() {
  return <FeedddApp store={store} />;
}

mount(App);
