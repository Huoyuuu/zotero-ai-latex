# Zotero AI LaTeX

在 Zotero 条目侧边栏新增“AI 公式 / AI LaTeX”区域：拖入或粘贴公式图片，调用 OpenAI-compatible Vision API，返回可复制的 LaTeX。

## 功能

- 设置 BASEURL、APIKEY、模型名字；模型名可选择也可手填，默认 `gpt-5.5`。
- 默认 Prompt 可在设置中修改。
- 支持拖拽图片、粘贴图片、选择图片。
- 识别完成后自动复制 LaTeX 到剪贴板，方便插入笔记/文本。

## 接口

插件调用：`{BASEURL}/chat/completions`，请求格式兼容 OpenAI Chat Completions vision content。

## 开发

```powershell
npm install
npm run build
```

构建产物在 `.scaffold/build/`。
