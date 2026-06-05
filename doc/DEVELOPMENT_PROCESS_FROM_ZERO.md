# Zotero GitHub Links 插件从 0 到成品开发过程记录

> 本文档记录本项目 `zotero-github-links` 从创建、实现、构建、发布、CI 修复、分支保护，到后续迭代修复的完整过程。  
> 该文档仅保存在本地 `doc/` 目录，并通过本地 git exclude 忽略，不上传到 GitHub。

---

## 1. 项目目标

开发一个 Zotero 7/8/9 插件：**Zotero GitHub Links**。

核心目标：

- 在 Zotero 右侧 Item Pane 中新增一个可折叠栏目。
- 自动显示当前论文关联的 GitHub 仓库链接。
- 不需要手动打开 PDF 查找代码链接。
- 支持从以下来源提取链接：
  - 条目 `url` 字段
  - 条目 `extra` 字段
  - PDF 附件全文索引内容
- 支持多个 GitHub 链接并去重。
- 提供点击打开、复制全部、刷新重提取功能。
- UI 尽量保持 Zotero 原生风格。

---

## 2. 初始化项目

### 2.1 创建目录

目标路径：

```text
D:\CSlearning\Programming\Codex\zotero-github-links
```

先确保父目录存在：

```powershell
New-Item -ItemType Directory -Force -Path 'D:\CSlearning\Programming\Codex'
```

### 2.2 克隆官方推荐模板

使用 windingwind 的 Zotero 插件模板：

```powershell
git clone https://github.com/windingwind/zotero-plugin-template.git `
  'D:\CSlearning\Programming\Codex\zotero-github-links'
```

模板提供了：

- `src/`：TypeScript 源码
- `addon/`：manifest、locale、样式、图标等插件资源
- `zotero-plugin.config.ts`：scaffold 构建配置
- GitHub Actions 工作流
- 测试和发布脚手架

---

## 3. 插件基础信息修改

修改 `package.json`：

```json
{
  "name": "zotero-github-links",
  "version": "1.0.0",
  "description": "Show GitHub repository links associated with Zotero items in the item details pane.",
  "config": {
    "addonName": "Zotero GitHub Links",
    "addonID": "github-links@zotero-plugin.local",
    "addonRef": "zoterogithublinks",
    "addonInstance": "ZoteroGitHubLinks",
    "prefsPrefix": "extensions.zotero.githublinks"
  },
  "author": "Huoyuuu"
}
```

关键字段说明：

- `addonID`：Zotero 插件唯一 ID。
- `addonRef`：chrome URI 命名空间，例如：

```text
chrome://zoterogithublinks/content/...
```

- `addonInstance`：挂到 `Zotero` 全局上的插件实例名。

### 3.1 manifest

修改 `addon/manifest.json`：

```json
{
  "manifest_version": 2,
  "name": "__addonName__",
  "version": "__buildVersion__",
  "description": "__description__",
  "homepage_url": "__homepage__",
  "author": "__author__",
  "icons": {
    "48": "content/icons/github.svg",
    "96": "content/icons/github.svg"
  },
  "applications": {
    "zotero": {
      "id": "__addonID__",
      "update_url": "__updateURL__",
      "strict_min_version": "6.999",
      "strict_max_version": "9.*"
    }
  }
}
```

其中：

- `strict_min_version: 6.999`：兼容 Zotero 7 beta 风格要求。
- `strict_max_version: 9.*`：当前目标兼容 Zotero 9。
- 图标改成 GitHub SVG，避免模板默认蓝色图标。

---

## 4. 核心代码结构设计

最终核心模块拆分为：

```text
src/modules/githubExtractor.ts
src/modules/itemPaneSection.ts
src/modules/preferenceScript.ts
```

职责：

| 文件 | 职责 |
|---|---|
| `githubExtractor.ts` | 提取 GitHub URL、PDF Fulltext fallback、缓存 |
| `itemPaneSection.ts` | 注册 Zotero ItemPaneManager section、渲染 UI |
| `preferenceScript.ts` | 偏好设置页面初始化 |

---

## 5. Item Pane 栏目注册

使用 Zotero 官方推荐 API：

```ts
Zotero.ItemPaneManager.registerSection({
  paneID: "github-links",
  pluginID: addon.data.config.addonID,
  header: {
    l10nID: "zoterogithublinks-github-url-section",
    label: SECTION_TITLE,
    icon: "chrome://zoterogithublinks/content/icons/github.svg",
  } as any,
  sidenav: {
    l10nID: "zoterogithublinks-github-url-section",
    label: SECTION_TITLE,
    tooltip: SECTION_TITLE,
    icon: "chrome://zoterogithublinks/content/icons/github.svg",
  } as any,
  onRender: ({ body, item, setSectionSummary }) => {
    ensureVisibleSectionTitle(body);
    renderSection(body, item, setSectionSummary, false);
  },
});
```

### 5.1 为什么不用旧 XUL overlay？

Zotero 7+ 推荐使用 `ItemPaneManager.registerSection()`，好处是：

- 栏目可折叠。
- 用户可在 Zotero Item Pane 自定义布局中拖动排序。
- 不需要手动 DOM 注入整个右侧栏。
- 更适配 Zotero 7/8/9 架构。

### 5.2 标题显示问题

第一次实现时，右侧栏只显示 GitHub 图标，没有显示栏目标题。

原因：

- scaffold 对 `.ftl` 中只有 attribute 的 message 处理不稳定。
- 某些 `mainWindow.ftl` key 被构建过滤，导致 header label 没加载。

解决：

1. 保留官方 `l10nID`。
2. 添加 `label` fallback。
3. 添加运行时兜底 `ensureVisibleSectionTitle()`：

```ts
function ensureVisibleSectionTitle(body: HTMLElement) {
  const doc = body.ownerDocument;
  if (!doc) return;

  const section =
    body.closest('[data-pane-id="github-links"], [paneid="github-links"], section') ||
    body.parentElement;
  if (!section) return;

  const existingText = (section.textContent || "").trim();
  if (existingText.includes(SECTION_TITLE)) return;

  const icon = section.querySelector('img, image, .icon, [class*="icon"]');
  const title = doc.createElement("span");
  title.className = "zgl-header-title";
  title.textContent = SECTION_TITLE;

  if (icon?.parentElement) {
    icon.parentElement.insertBefore(title, icon.nextSibling);
  } else {
    const header = section.querySelector('header, [class*="header"], [class*="head"]');
    header?.prepend(title);
  }
}
```

中文 Zotero 显示：

```text
GitHub 链接
```

英文 Zotero 显示：

```text
GitHub URL
```

---

## 6. GitHub 链接提取逻辑

核心入口：

```ts
extractGitHubLinks(item: Zotero.Item, forceRefresh = false)
```

提取来源：

1. `item.getField("url")`
2. `item.getField("extra")`
3. PDF 附件全文

### 6.1 基础 URL 正则

```ts
const normal = /https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/gi;
```

然后做清理：

```ts
function normalizeGitHubURL(url: string): string {
  return url.replace(/[\s\])}>.,;:'"，。；：）】》]+$/g, "").replace(/\/$/, "");
}
```

### 6.2 PDF 附件筛选

```ts
function isPDFAttachment(att: Zotero.Item | false | undefined): att is Zotero.Item {
  if (!att) return false;
  try {
    if (att.isPDFAttachment?.()) return true;
  } catch (err) {
    Zotero.debug(`[Zotero GitHub Links] PDF attachment check failed: ${err}`);
  }
  return String((att as any).attachmentFilename || "")
    .toLowerCase()
    .endsWith(".pdf");
}
```

### 6.3 Zotero Fulltext API 尝试

插件优先尝试：

```ts
Zotero.Fulltext.isIndexed(attID)
Zotero.Fulltext.indexItems([attID])
Zotero.Fulltext.getItemText(attID)
Zotero.Fulltext.getCachedItemText(attID)
Zotero.Fulltext.getCachedPageText(attID)
Zotero.Fulltext.getPages(attID)
```

所有调用都放入 try-catch，避免阻塞 Item Pane 渲染。

### 6.4 Zotero 9 中遇到的问题

在 Zotero 9.0.4 测试时，Debug Output 显示 PDF 已经索引成功，但 URL 被拆词：

```text
'https', 'github', 'thudm', ...
```

也就是说，全文索引中的内容不一定保留原始：

```text
https://github.com/THUDM/GraphMAE2
```

而可能变成：

```text
https github com thudm graphmae2
```

这会导致普通 URL 正则匹配不到。

### 6.5 增加 tokenized URL 重建

为 Zotero 9 的拆词索引增加保守重建：

```ts
const tokenized = /(?:https?\s+)?github\s+(?:com\s+)?([a-z0-9][\w.-]{0,38})\s+([a-z0-9][\w.-]{0,100})/gi;
```

匹配后重建：

```ts
https://github.com/${owner}/${repo}
```

同时过滤明显不是仓库名的词：

```ts
function isLikelyNonRepoToken(token: string): boolean {
  return /^(com|www|http|https|doi|org|the|and|for|with|from|permission|copyright|code|available)$/i.test(token);
}
```

### 6.6 Fulltext cache / PDFWorker fallback

除了 Fulltext API，还尝试：

- `getItemProcessorCacheFile`
- `getProcessorCacheFile`
- `getCacheFile`
- `IOUtils.readUTF8`
- `ChromeUtils.importESModule("resource://gre/modules/osfile.sys.mjs")`
- `Zotero.PDFWorker.getFullText`
- `Zotero.PDFWorker.extractText`
- `Zotero.PDFWorker.getText`

目的：尽可能兼容 Zotero 7/8/9 的 API 变化。

---

## 7. UI 功能实现

栏目中显示：

- GitHub 仓库列表
- 复制全部按钮
- 刷新/重新提取按钮

链接显示为：

```text
owner/repo
```

hover title 显示完整 URL。

点击打开：

```ts
Zotero.launchURL(url);
```

复制全部：

```ts
const helper = (Components.classes as any)[
  "@mozilla.org/widget/clipboardhelper;1"
].getService(Components.interfaces.nsIClipboardHelper) as nsIClipboardHelper;
helper.copyString(links.join("\n"));
```

无链接时提示：

- 英文：`No GitHub links found. The PDF may need to be re-indexed.`
- 中文：`未找到 GitHub 链接（PDF 可能需要重新索引）。`

---

## 8. 偏好设置

添加偏好项：

```js
pref("extractFromPDF", true);
```

文件：

```text
addon/prefs.js
```

偏好 UI：

```xml
<checkbox
  id="zotero-prefpane-__addonRef__-extractFromPDF"
  preference="extractFromPDF"
  data-l10n-id="pref-extract-from-pdf"
/>
```

文案：

- 英文：Automatically extract GitHub links from indexed PDF full text
- 中文：自动从已索引的 PDF 全文中提取 GitHub 链接

---

## 9. 样式

样式文件：

```text
addon/content/zoteroPane.css
```

主要样式：

```css
.zotero-github-links-section {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.45;
}

.zgl-toolbar {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-bottom: 6px;
}

.zgl-row a {
  color: var(--accent-blue, #0969da);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.zgl-header-title {
  margin-left: 6px;
  font-weight: 600;
  color: var(--fill-primary, currentColor);
}
```

---

## 10. 图标处理

新增 GitHub SVG：

```text
addon/content/icons/github.svg
```

用途：

- Item Pane section header 图标
- sidenav 图标
- manifest 插件图标

manifest 中改为：

```json
"icons": {
  "48": "content/icons/github.svg",
  "96": "content/icons/github.svg"
}
```

这样 Zotero 插件列表中不再显示模板默认蓝色图标。

---

## 11. 构建过程

安装依赖：

```powershell
npm install
```

构建：

```powershell
npm run build
```

构建产物：

```text
.scaffold/build/zotero-git-hub-links.xpi
```

本地完整路径：

```text
D:\CSlearning\Programming\Codex\zotero-github-links\.scaffold\build\zotero-git-hub-links.xpi
```

Lint：

```powershell
npm run lint:check
```

自动格式化：

```powershell
npm run lint:fix
```

---

## 12. 构建时遇到的问题

### 12.1 Windows 下 scaffold import 问题

一开始使用：

```ts
import { defineConfig } from "zotero-plugin-scaffold";
```

在某些 Windows + Node/Jiti 环境中出现：

```text
No "exports" main defined in node_modules/zotero-plugin-scaffold/package.json
```

临时本地解决方式：

```ts
import { defineConfig } from "./node_modules/zotero-plugin-scaffold/dist/index.js";
```

但该写法曾在 GitHub Actions Linux 环境里因为包版本差异出现路径不一致问题。后续通过升级 `zotero-plugin-scaffold` patch 版本缓解。

### 12.2 Prettier / ESLint 问题

CI 初始失败：

```text
Code style issues found in 6 files. Run Prettier with --write to fix.
```

处理：

```powershell
npm run lint:fix
```

另有 ESLint `no-empty` 问题，原因是：

```ts
catch (_) {}
```

改为：

```ts
catch (err) {
  Zotero.debug(`[Zotero GitHub Links] ... ${err}`);
}
```

---

## 13. GitHub 仓库创建与发布

### 13.1 安装 GitHub CLI

本机无 `gh`，也无 `winget`，因此从 GitHub CLI release 下载 Windows zip。

最终 `gh.exe` 路径：

```text
D:\CSlearning\Programming\Codex\tools\gh\bin\gh.exe
```

检查登录：

```powershell
& 'D:\CSlearning\Programming\Codex\tools\gh\bin\gh.exe' auth status
```

账号：

```text
Huoyuuu
```

权限包含：

```text
repo
```

### 13.2 初始化仓库

为避免带着模板仓库历史，删除 `.git` 后重新初始化：

```powershell
Remove-Item -Recurse -Force .git
git init -b main
git add .
git commit -m "Initial Zotero GitHub Links plugin"
```

### 13.3 创建 GitHub 仓库并 push

```powershell
gh repo create Huoyuuu/zotero-github-links --public --source . --remote origin --push
```

仓库：

```text
https://github.com/Huoyuuu/zotero-github-links
```

### 13.4 发布 release

初始版本：

```powershell
gh release create v1.0.0 .scaffold/build/zotero-git-hub-links.xpi `
  --repo Huoyuuu/zotero-github-links `
  --title "Zotero GitHub Links v1.0.0" `
  --notes "Initial release..."
```

后续发布：

- `v1.0.1`：修复 GitHub 图标和 URL 提取逻辑。
- `v1.0.2`：修复 Item Pane 栏目标题显示。

---

## 14. GitHub Actions 与 PR 处理

仓库创建后 Dependabot 自动开了 4 个 PR：

- Bump eslint from 9.39.2 to 10.4.1
- Bump typescript from 5.9.3 to 6.0.3
- Bump @types/node from 24.10.0 to 25.9.1
- Bump all-non-major group

其中 ESLint 10 与：

```text
@zotero-plugin/eslint-config@0.6.7
```

存在 peer dependency 冲突。

处理策略：

- 关闭 4 个 PR。
- 删除对应 Dependabot 分支。
- 保留当前稳定工具链。

---

## 15. Release Workflow 失败问题

初始 release 后，模板自带 workflow 被 tag push 触发，再次尝试创建同名 release：

```text
Validation Failed: Release already_exists field tag_name
```

解决：

把 `.github/workflows/release.yml` 从 tag push 自动触发改为手动触发：

```yaml
on:
  workflow_dispatch:
```

避免和手动 `gh release create` 冲突。

---

## 16. main 分支保护

配置 main 分支保护：

- 禁止 force push
- 禁止删除
- 要求状态检查：
  - `lint`
  - `build`
  - `test`
- 要求分支最新：

```json
"required_status_checks": {
  "strict": true,
  "contexts": ["lint", "build", "test"]
}
```

通过 GitHub API 设置：

```powershell
gh api --method PUT repos/Huoyuuu/zotero-github-links/branches/main/protection --input -
```

---

## 17. 后续迭代记录

### 17.1 v1.0.1

修复：

- 插件列表图标改成 GitHub 图标。
- 增强 URL 提取逻辑。
- 兼容 Zotero 9 Fulltext tokenized URL。

Release：

```text
https://github.com/Huoyuuu/zotero-github-links/releases/tag/v1.0.1
```

### 17.2 v1.0.2

修复：

- Item Pane section 只显示图标、不显示名字的问题。
- 增加运行时 header title fallback。
- 中文显示 `GitHub 链接`，英文显示 `GitHub URL`。

Release：

```text
https://github.com/Huoyuuu/zotero-github-links/releases/tag/v1.0.2
```

注意：

- 提交信息最终改为：

```text
fix: show GitHub URL section title
```

- release notes 最终为：

```text
Show a visible GitHub URL/GitHub 链接 section title in the item pane.
```

不再在 fix/release 文案里提及 author 修改。

---

## 18. 当前成品状态

仓库：

```text
https://github.com/Huoyuuu/zotero-github-links
```

最新 release：

```text
https://github.com/Huoyuuu/zotero-github-links/releases/tag/v1.0.2
```

本地 XPI：

```text
D:\CSlearning\Programming\Codex\zotero-github-links\.scaffold\build\zotero-git-hub-links.xpi
```

安装方式：

1. Zotero → Tools → Add-ons。
2. 拖入 `.xpi`。
3. 重启 Zotero。
4. 选中带 PDF 的论文条目。
5. 右侧 Item Pane 查看 `GitHub 链接` / `GitHub URL` 栏目。
6. 若没显示，点击刷新按钮重新提取。

---

## 19. 已知限制

1. Zotero Fulltext API 在 7/8/9 间存在差异。
2. PDF URL 如果被断行、连字符拆开，仍可能需要更多启发式规则。
3. 当前只支持 GitHub，不支持 GitLab / Bitbucket / Papers with Code。
4. 当前 tokenized URL 重建是保守策略，可能漏掉极端格式。
5. 栏目标题因 scaffold/FTL 过滤问题做了运行时 fallback。

---

## 20. 后续可优化方向

- 支持 GitLab / Bitbucket。
- 支持 Papers with Code API。
- 增加写回 Extra 字段功能。
- 增加批量扫描当前 collection。
- 增加缓存持久化。
- 增加单元测试覆盖 URL 正则和 tokenized 重建。
- 增加设置项：是否显示完整 URL / owner-repo 简写。
- 增加设置项：是否自动触发 PDF 索引。

---

## 21. 常用命令汇总

```powershell
# 安装依赖
npm install

# 构建
npm run build

# 检查格式和 lint
npm run lint:check

# 自动修复格式和部分 lint
npm run lint:fix

# 查看 git 状态
git status --short --branch

# 发布 release
$gh='D:\CSlearning\Programming\Codex\tools\gh\bin\gh.exe'
& $gh release create vX.Y.Z .scaffold\build\zotero-git-hub-links.xpi `
  --repo Huoyuuu/zotero-github-links `
  --title "Zotero GitHub Links vX.Y.Z" `
  --notes "Release notes"
```

---

## 22. 本地忽略说明

本文档仅为本地开发记录，不上传 GitHub。

忽略策略：

- 使用 `.git/info/exclude` 忽略：

```text
doc/DEVELOPMENT_PROCESS_FROM_ZERO.md
```

这样不会影响仓库 `.gitignore`，也不会影响已在仓库中的模板 `doc/README-frFR.md` 和 `doc/README-zhCN.md`。
