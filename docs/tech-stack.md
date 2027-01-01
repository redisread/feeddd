# feeddd 技术栈与工具链

> 本页只记录当前仓库能从源码或配置确认的事实。没有写入仓库的 Xcode、Poki 签名服务、Android SDK 和发布凭据不在版本库中；相关表格会明确标注“仓库未声明”。

## 表 1：前端 / 客户端技术栈

| 层次 | 技术/版本 | 当前用途 | 事实来源 |
| --- | --- | --- | --- |
| 跨端运行时 | NSH `0.12.0` | 一套 TSX 代码覆盖 iOS、Android、macOS AppKit 和 Web | `.nsh_version`、`AGENTS.md`、`README.md` |
| 根入口 | `App.tsx` + `mount()` | 创建 store、接入 NSH `Storage`、选择 Web proxy、挂载 `FeedddApp` | `App.tsx` |
| 语言与视图 | TypeScript strict + TSX | `tsconfig.json` extends generated `.nsh/tsconfig.json`；共享 UI 使用 TSX | `tsconfig.json`、`src/ui/*` |
| 响应式状态 | NSH `signal` / `effect` | 页面状态、store 快照、导航和 modal 状态；不引入 React 运行时 | `src/ui/feeddd-app.tsx` |
| 基础 NSH UI | `nsh` | `View`、`Text`、`Scroll`、`List`、`Image`、`Storage`、`openUrl`、平台信息 | `App.tsx`、`src/ui/*` |
| 原生基础控件 | `nsh/base` | `Input`、`NavStack`、`createNavStack`、`NavPage`、`Sheet`、`ContextMenu`、`MenuItem` | `src/ui/feeddd-app.tsx`、`modals.tsx`、`article-list.tsx`、`reader-pane.tsx` |
| 移动端控件 | `nsh/mobile` | `BackHandler`、`Haptics`、`Icon`、系统 `TabBar` | `src/ui/feeddd-app.tsx`、`reader-pane.tsx` |
| 长列表 | NSH 虚拟化 `List` | 文章列表使用 `keyExtractor`、`estimatedItemSize=108`、原生 `refreshing/onRefresh`；只创建视口附近行 | `src/ui/article-list.tsx` |
| 原生导航 | `NavStack` / `NavPage` | 手机端 tab 根页和阅读器 push；`headerLargeTitle`、`headerRightItems`、`popOnSwipe`、`hidesBottomBarWhenPushed` | `src/ui/feeddd-app.tsx` |
| 交互表面 | `Sheet` / `ContextMenu` | 排版、添加订阅、OPML、规则等移动端底部抽屉；文章长按系统菜单 | `src/ui/modals.tsx`、`article-list.tsx`、`reader-pane.tsx` |
| 视觉/触感 | `glassEffect`、`backdropFilter`、`Haptics` | iOS/原生 Liquid Glass 胶囊和按钮；较旧平台由 blur fallback；点击使用 selection haptic | `src/ui/components.tsx`、`reader-pane.tsx` |
| 本地存储 | NSH `Storage` → `KeyValueStorage` | 持久化 store JSON；核心也提供内存 storage 供测试/嵌入 | `App.tsx`、`src/core/contracts.ts`、`storage.ts` |
| 业务核心 | TypeScript `src/core/*` | RSS/Atom/JSON Feed、HTML 提取、全文、规则、OPML、store；核心只依赖内部模块和平台提供的 `fetch` 类型 | `src/core/*` |

## 表 2：后端与部署技术栈

| 层次 | 技术/版本 | 当前用途 | 事实来源 |
| --- | --- | --- | --- |
| Web 代理运行时 | Cloudflare Worker | `worker/index.ts` 处理同源 `/api/fetch`，其他路径交给静态资源绑定 | `worker/index.ts`、`wrangler.jsonc` |
| 静态资源 | Workers Static Assets | `ASSETS` binding 服务 NSH Web 输出 | `wrangler.jsonc`：`assets.directory=.nsh/out/web/feeddd`、`binding=ASSETS` |
| Worker 入口 | `worker/index.ts` | `main` 配置指向该文件；非 `/api/fetch` 请求调用 `env.ASSETS.fetch` | `wrangler.jsonc`、`worker/index.ts` |
| 代理方法 | GET / OPTIONS | OPTIONS 返回 CORS；`/api/fetch` 拒绝非 GET；上游也固定 GET | `worker/index.ts` |
| CORS | `Access-Control-Allow-Origin: *` | 允许浏览器读取 feed；暴露 `ETag`、`Last-Modified`、`Content-Type` | `worker/index.ts` |
| SSRF 防护 | hostname/IP scheme 校验 | 拒绝非 HTTP(S)、URL credentials、本地主机、云元数据、私网/loopback/link-local/ULA 等；重定向逐跳校验 | `worker/index.ts` |
| 资源限制 | 最多 3 次重定向、10 秒超时、2 MiB body | 降低代理被滥用和大响应拖垮的风险 | `worker/index.ts` |
| SPA 行为 | `not_found_handling: "single-page-application"` | 静态资源未命中时回退 SPA shell | `wrangler.jsonc` |
| Wrangler 配置 | Worker `feeddd`，compatibility date `2026-12-01` | 由 Wrangler 读取 `wrangler.jsonc` 执行部署 | `wrangler.jsonc` |
| 依赖清单 | 根目录没有 `package.json` | 当前仓库未声明 npm/pnpm 依赖清单；Wrangler schema 指向 `node_modules/wrangler/config-schema.json`，但版本不在仓库 package manifest 中 | 根目录文件清单、`wrangler.jsonc` |

## 表 3：仓库工具链清单

| 工具/流程 | 当前命令或状态 | 事实来源 |
| --- | --- | --- |
| NSH 类型检查 | `nsh check .` | `AGENTS.md`、`.github/workflows/ci.yml` |
| NSH 应用测试 | `nsh test .` | `AGENTS.md`、`.github/workflows/ci.yml` |
| NSH 构建 | `nsh build .` | `AGENTS.md`、`.github/workflows/ci.yml` |
| NSH 打包 | README 示例：`nsh package . --target web|macos|ios|android --out ...` | `README.md`；具体签名能力取决于打包主机，仓库不保存签名凭据 |
| Core 单测 | `node --test src/core/*.test.mjs` | `AGENTS.md`、`.github/workflows/ci.yml` |
| Node 版本 | CI `node-version: "24"`；README 要求 Node 24 | `.github/workflows/ci.yml`、`README.md` |
| TypeScript 配置 | `tsconfig.json` extends `./.nsh/tsconfig.json`，include `**/*.ts` / `**/*.tsx` | `tsconfig.json` |
| NSH 版本来源 | `.nsh_version` 固定 `0.12.0`；CI 读取它并安装对应 NSH | `.nsh_version`、`.github/workflows/ci.yml` |
| Wrangler | `wrangler.jsonc` 描述 Worker、入口、静态目录和 SPA 回退；仓库没有 `package.json` 锁定 Wrangler 版本 | `wrangler.jsonc`、根目录文件清单 |
| CI | GitHub Actions `quality` job；PR、main push、手动 dispatch 触发；Ubuntu，10 分钟超时 | `.github/workflows/ci.yml` |
| CI action 版本 | checkout pinned `3d3c42e...`（注释 v7.0.1）、setup-node pinned `949feb2...`（注释 v7.1.0）、NSH setup pinned `1c198b...`（注释 v1） | `.github/workflows/ci.yml` |
| CI 权限/并发 | `contents: read`；同 workflow/ref 并发，PR 新运行取消旧运行 | `.github/workflows/ci.yml` |
| Stamp 协作 | 分支、PR、独立审查和合并通过 Stamp；本 PR 也遵循该流程 | `AGENTS.md` |
| Xcode / Poki | 仓库未声明版本、脚本或凭据；iOS 签名/真机安装属于仓库外验收流程 | 当前仓库配置未出现 Xcode/Poki 配置 |
| Android SDK | 仓库未声明 SDK 路径、版本或安装脚本；Android 打包依赖外部主机环境 | 当前仓库配置未出现 Android SDK 配置 |

## 关键配置文件速查

| 文件 | 作用 |
| --- | --- |
| `.nsh_version` | NSH 版本唯一文本来源：`0.12.0` |
| `nsh.json` | NSH 应用 ID `com.redisread.feeddd`、版本 `0.1.0`、build `1` |
| `App.tsx` | runtime 组装：Storage、fetcher、Web proxy、Starter Pack、应用挂载 |
| `tsconfig.json` | 使用 NSH 生成的 TypeScript 配置并纳入 TS/TSX |
| `wrangler.jsonc` | Worker 名、入口、compatibility date、Static Assets binding、SPA fallback |
| `worker/index.ts` | `/api/fetch` 代理、SSRF 规则、超时、重定向和响应大小限制 |
| `.github/workflows/ci.yml` | Node 24、NSH 安装、`check`/core test/`nsh test`/`nsh build` 门禁 |
| `AGENTS.md` | 代码边界、验证命令、Stamp 协作规则 |

## 当前可复现门禁

```sh
nsh check .
node --test src/core/*.test.mjs
nsh test .
nsh build .
```

上述四步是仓库 `AGENTS.md` 和 GitHub Actions `quality` job 共同要求的最小质量门禁。Web/原生打包、Xcode/Poki 签名和 Android SDK 不属于该 CI job 的仓库内可复现部分，应在具备相应外部工具链的验收主机上单独执行。
