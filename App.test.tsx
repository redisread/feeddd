import { expect, open, test } from "nsh/test";

test("renders feeddd list and filters muted sponsor item", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("未读");
  expect(app.texts()).toContain("为什么本地优先（Local-first）的 RSS 阅读器体验更好");
  expect(app.texts()).not.toContain("[推广] 限时五折：某云服务年终促销");
});

test("opens article, fetches full text, switches reading mode and theme", async () => {
  const app = await open("./App.tsx");
  await app.press("为什么本地优先（Local-first）的 RSS 阅读器体验更好");
  expect(app.texts()).toContain("双模式阅读：告别未读红点焦虑");

  await app.press("一键提取全文");
  expect(app.texts()).toContain("原文补充段落（全文提取预览）");
  expect(app.texts()).toContain("已抓全文");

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

test("supports desktop three-pane layout and management modals", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 800 });
  expect(app.texts()).toContain("feeddd");
  expect(app.texts()).toContain("选择一篇文章开始阅读");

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
