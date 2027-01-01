# feeddd 架构

> 本文基于当前 `main`（`3d52752a`）的源码与配置整理。代码边界以 `App.tsx`、`src/core/*`、`src/ui/*`、`worker/index.ts`、`nsh.json`、`wrangler.jsonc` 和 `.github/workflows/ci.yml` 为准。

## 1. 总体分层

```text
┌──────────────────────────────────────────────────────────────┐
│ 四端宿主                                                     │
│ iOS │ Android │ macOS AppKit │ Web                           │
│ NSH mount / platform capabilities                            │
└──────────────────────────────┬───────────────────────────────┘
                               │ App.tsx 注入 Storage + HttpFetcher
┌──────────────────────────────▼───────────────────────────────┐
│ src/ui/*：共享响应式视图层                                    │
│ FeedddApp · ArticleList · ReaderPane · Sidebar · Sheets       │
│ 桌面三栏 / 平板 / 手机自适应；List、NavStack、TabBar 等原生控件 │
└──────────────────────────────┬───────────────────────────────┘
                               │ 仅消费 src/core/index.ts 契约
┌──────────────────────────────▼───────────────────────────────┐
│ src/core/*：零第三方运行时依赖的本地核心引擎                  │
│ FeedddStore · RSS/Atom/JSON Feed · HTML 提取 · 规则 · OPML     │
│ 文章/订阅源/高亮/偏好状态、查询缓存、持久化与刷新编排           │
└───────────────┬───────────────────────────┬───────────────────┘
                │                           │
       ┌────────▼────────┐         ┌────────▼──────────────────┐
       │ 本地持久化       │         │ 网络层                     │
       │ NSH Storage      │         │ 原生：直接 fetch 订阅源/全文 │
       │ KeyValueStorage  │         │ Web：同源 /api/fetch 代理   │
       └─────────────────┘         └──────────┬────────────────┘
                                             │
                              ┌──────────────▼───────────────┐
                              │ worker/index.ts               │
                              │ Cloudflare Worker + ASSETS    │
                              │ SSRF-safe CORS feed proxy     │
                              └────────────────────────────────┘
```

`App.tsx` 负责组装运行时边界：把 NSH `Storage` 映射为 `KeyValueStorage`，把 `createHttpFetcher` 配置为原生直连或 Web `/api/fetch`。核心引擎不导入 UI，也不依赖 Cloudflare bindings；UI 只通过 `src/core/index.ts` 的类型和 `FeedddStore` 接口工作。

## 2. 核心模块职责

| 模块 | 主要职责 | 事实来源 |
| --- | --- | --- |
| `src/core/contracts.ts` | `FeedddStore`、`HttpFetcher`、`KeyValueStorage`、刷新/全文/OPML 等稳定接口 | `contracts.ts` |
| `src/core/feed-parser.ts` | 解析 RSS 2.0、Atom 1.0、JSON Feed 1.1；从站点 HTML 发现 feed；输出文章结构、封面和摘要 | `feed-parser.ts`、`engine.test.mjs` |
| `src/core/xml.ts` | 无第三方 XML 依赖的 XML 节点解析辅助 | `xml.ts` |
| `src/core/html.ts` | HTML 清理、实体解码、相对 URL 解析、正文提取、ReaderBlock 转换、阅读时长估算 | `html.ts` |
| `src/core/rules.ts` | 关键词/正则、标题/正文/作者/全部字段、订阅源/文件夹范围；产生静音、加权、自动星标结果 | `rules.ts` |
| `src/core/opml.ts` | OPML 2.0 导入/导出与文件夹归属 | `opml.ts` |
| `src/core/starter-feeds.ts` | 15 条已验证的 Starter Pack（AI & ML、Engineering、Design & Web、中文精选） | `starter-feeds.ts` |
| `src/core/storage.ts` | 内存存储和 HTTP fetcher；Web 可拼接代理 URL，透传条件请求头 | `storage.ts` |
| `src/core/store.ts` | 本地状态、乐观更新、350ms 防抖落盘、失败恢复、O(1) ID 索引、筛选/未读缓存、刷新、全文、配额裁剪 | `store.ts` |
| `src/ui/*` | 共享 TSX 视图；桌面/平板/手机自适应，虚拟化 `List`，原生 `NavStack`/`NavPage`、`TabBar`、`Sheet`、`ContextMenu`，iOS Liquid Glass 与 Haptics | `feeddd-app.tsx`、`article-list.tsx`、`reader-pane.tsx` |
| `worker/index.ts` | Web 同源 `/api/fetch` GET 代理；静态资源转发；SSRF 校验、重定向校验、超时和响应大小限制 | `worker/index.ts` |

## 3. 关键数据流

### 3.1 冷启动与后台刷新

1. `App.tsx` 创建 `FeedddStore`，注入 NSH `Storage` 和 fetcher。
2. `FeedddApp` 订阅 store，然后调用 `store.init({ starterPack: STARTER_FEEDS })`。
3. 若已有持久化快照，store 恢复 feeds、articles、rules、highlights 和 prefs，并重新应用规则。
4. 若本地没有订阅源，首次初始化写入 Starter Pack。
5. 初始化完成后 UI 立即挂载；若没有文章，`FeedddApp` 在后台调用 `refreshAll()`，不阻塞首屏。
6. 刷新期间更新进度；完成后返回每个源的 `updated`、`not_modified` 或 `error`，并一次性持久化。

### 3.2 刷新、错误隔离与持久化

| 环节 | 当前实现 |
| --- | --- |
| 并发 | 默认 `refreshConcurrency = 5`，`refreshAll()` 建立最多 5 个 worker，按订阅源 ID 消费队列 |
| 单源失败 | `refreshSingleFeed()` 将错误写入该 feed 的健康状态和 `lastError`，返回 `status: "error"`，不会中止其他源 |
| 进度通知 | 刷新进度至少间隔 200ms 发出一次，结束时再发最终快照 |
| 高频交互 | `markRead`、星标、稍后读、高亮和偏好更新先改内存并通知订阅者 |
| 防抖落盘 | 默认 `persistDebounceMs = 350`；`flushPersist()` 可等待最新写入 |
| 失败恢复 | 落盘链在下一次写入前从 rejected 状态恢复；最近一次失败由 `flushPersist()` 继续报告 |
| 索引 | feeds/articles 变更时重建 `Map`，`getFeedById`/`getArticle` 为 O(1) 查找 |
| 缓存 | 过滤文章、未读计数和按 feed/folder 的未读统计按快照引用缓存，状态变化后失效 |
| 配额裁剪 | 默认每个 feed 最多保留 40 篇未固定文章；星标、稍后读和有高亮文章固定保留；已有结构化 blocks 时删除冗余 `contentHtml` |

### 3.3 Web 网络路径

```text
Web FeedddApp
  └─ createHttpFetcher({ proxyUrl: "/api/fetch" })
       └─ GET /api/fetch?url=<encoded target>
            └─ worker/index.ts
                 ├─ validateTargetUrl(target)
                 ├─ 手动跟随并逐跳校验最多 3 次重定向
                 ├─ fetch upstream（10 秒 AbortController 超时）
                 ├─ 限制响应体 2 MiB
                 └─ 返回 CORS + ETag/Last-Modified/Content-Type
```

原生 iOS、Android、macOS 路径不经过 Worker，直接由 `createHttpFetcher()` 请求源地址。Web 可以通过 `ReaderPrefs.webProxyUrl` 覆盖默认同源代理。

## 4. 安全边界

| 边界 | 规则 |
| --- | --- |
| URL scheme | 代理只接受 `http:` / `https:`；拒绝其他 scheme |
| URL credentials | 拒绝 URL 中的 username/password |
| 本地主机 | 拒绝 `localhost`、`.localhost`、`.local`、`.internal` 和 `metadata.google.internal` |
| IPv4 | 拒绝 0/8、10/8、127/8、169.254/16、172.16/12、192.168/16、100.64/10 等 loopback、私网、链路本地、CGNAT 和未指定地址 |
| IPv6 | 拒绝 `::1`、`::`、`fe80:`、`fc`/`fd` ULA 和 IPv4-mapped `::ffff:` |
| Redirect | 每一跳重新执行同样的 URL 校验，最多 3 跳 |
| 资源上限 | 单次请求 10 秒超时；`Content-Length` 或实际 body 超过 2 MiB 返回 502 |
| 浏览器边界 | Worker 设置 `Access-Control-Allow-Origin: *`，仅允许 GET/OPTIONS 和条件请求头；非 `/api/fetch` 路径交给 `ASSETS` |
| 本地数据 | NSH Storage 只保存本地状态；代码与测试不提交密钥、`.dev.vars` 或个人 OPML |

## 5. 跨端能力矩阵

| 能力 | iOS | Android | macOS | Web |
| --- | --- | --- | --- | --- |
| 共享核心解析/规则/OPML/store | ✓ | ✓ | ✓ | ✓ |
| 订阅源/全文网络 | 直连 | 直连 | 直连 | 同源 `/api/fetch`，可配置代理 |
| 自适应布局 | 手机 | 手机 | 桌面三栏 | 宽屏三栏 / 平板 / 390px 窄屏 |
| 原生导航 | `NavStack`/`NavPage`，大标题，滑动返回 | `NavStack`/`NavPage`，返回手势 | 共享 UI，桌面布局 | 共享 UI，浏览器布局 |
| 原生列表与刷新 | 虚拟化 `List`、下拉刷新、Haptics | 虚拟化 `List`、下拉刷新 | 虚拟化 `List` | `List` 退化为 Web 可用实现 |
| Liquid Glass | `glassEffect: "regular interactive"` | NSH 兼容玻璃效果 | NSH 兼容效果 | `backdropFilter` 降级 |
| 系统 TabBar | `nsh/mobile` `TabBar` | `nsh/mobile` `TabBar` | 无系统 TabBar | 共享底部导航回退 |
| 原生签名/安装 | 由外部 Xcode/Poki/设备流程负责，仓库不声明凭据 | 需要外部 Android SDK/设备流程 | `nsh package --target macos` | Cloudflare Worker 部署 |
