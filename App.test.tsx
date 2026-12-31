import { expect, open, test } from "nsh/test";
import { createDemoStore } from "./src/ui/demo-store.ts";

const STORAGE_KEY = "feeddd:store:v1";

function seededStorage() {
  const snapshot = createDemoStore().getSnapshot();
  return { [STORAGE_KEY]: JSON.stringify(snapshot) };
}

test("renders feeddd list from persisted store and filters muted sponsor item", async () => {
  const app = await open("./App.tsx", { storage: seededStorage(), network: {} });
  expect(app.texts()).toContain("未读");
  expect(app.texts()).toContain("为什么本地优先（Local-first）的 RSS 阅读器体验更好");
  expect(app.texts()).not.toContain("[推广] 限时五折：某云服务年终促销");
});

test("opens article, shows source badge, handles full-text failure, switches mode and theme", async () => {
  const app = await open("./App.tsx", {
    storage: seededStorage(),
    network: {
      "*": { status: 500, body: "offline" },
    },
  });
  await app.press("为什么本地优先（Local-first）的 RSS 阅读器体验更好");
  expect(app.texts()).toContain("源摘要");
  expect(app.texts()).toContain("双模式阅读：告别未读红点焦虑");

  await app.press("一键提取全文");
  expect(app.texts()).toContain("重试全文");

  await app.press("排版与主题设置");
  expect(app.texts()).toContain("Paper");
  expect(app.texts()).toContain("Sepia");
  expect(app.texts()).toContain("Ink");
  expect(app.texts()).toContain("OLED");
  await app.press("Sepia");

  await app.press("返回");
  await app.press("切换阅读模式");
  expect(app.texts()).toContain("River");
});

test("supports desktop three-pane layout, feed health, and management modals", async () => {
  const app = await open("./App.tsx", {
    width: 1280,
    height: 800,
    storage: seededStorage(),
    network: {},
  });
  expect(app.texts()).toContain("feeddd");
  expect(app.texts()).toContain("选择一篇文章开始阅读");
  expect(app.texts()).toContain("异常：请求超时（示例健康告警状态）");

  await app.press("+ 订阅");
  expect(app.texts()).toContain("添加订阅源");
  await app.press("关闭");

  await app.press("规则");
  expect(app.texts()).toContain("静音与加权规则");
  await app.press("关闭");

  await app.press("OPML");
  expect(app.texts()).toContain("OPML 2.0 导入与导出");
  await app.press("关闭");
});
