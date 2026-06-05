import { copyToClipboard, fileToDataURL, imageToLatex } from "./visionLatex";

const SECTION_TITLE = isChineseLocale() ? "AI 公式" : "AI LaTeX";
const PANE_ID = "ai-latex";

export function registerItemPaneSection() {
  Zotero.ItemPaneManager.registerSection({
    paneID: PANE_ID,
    pluginID: addon.data.config.addonID,
    header: {
      l10nID: "zoteroailatex-ai-latex-section",
      label: SECTION_TITLE,
      icon: `chrome://${addon.data.config.addonRef}/content/icons/formula.svg`,
    } as any,
    sidenav: {
      l10nID: "zoteroailatex-ai-latex-section",
      label: SECTION_TITLE,
      tooltip: SECTION_TITLE,
      icon: `chrome://${addon.data.config.addonRef}/content/icons/formula.svg`,
    } as any,
    onRender: ({ body, setSectionSummary }) => {
      renderSection(body, setSectionSummary);
    },
  });
}

function renderSection(
  body: HTMLElement,
  setSectionSummary?: (summary: string) => void,
) {
  body.classList.add("zai-section");
  body.textContent = "";
  setSectionSummary?.("Ready");

  const doc = body.ownerDocument!;
  const drop = doc.createElement("div");
  drop.className = "zai-drop";
  drop.tabIndex = 0;
  drop.textContent = isChineseLocale()
    ? "拖入/粘贴公式图片，自动识别为 LaTeX"
    : "Drop/paste a formula image to convert it to LaTeX";

  const status = doc.createElement("div");
  status.className = "zai-status";
  status.textContent = isChineseLocale()
    ? "请先在插件设置里填写 BASEURL、APIKEY、模型名。"
    : "Configure Base URL, API key and model in preferences first.";

  const output = doc.createElement("textarea");
  output.className = "zai-output";
  output.rows = 8;
  output.placeholder = isChineseLocale() ? "LaTeX 会显示在这里" : "LaTeX output";

  const actions = doc.createElement("div");
  actions.className = "zai-actions";
  const choose = button(body, isChineseLocale() ? "选择图片" : "Choose image");
  const copy = button(body, isChineseLocale() ? "复制" : "Copy");
  const insert = button(body, isChineseLocale() ? "复制后自行插入" : "Copy for insert");
  actions.append(choose, copy, insert);

  const fileInput = doc.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;

  choose.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const f = fileInput.files?.[0];
    if (f) void processFile(f, status, output, setSectionSummary);
  });
  copy.addEventListener("click", () => output.value && copyToClipboard(output.value));
  insert.addEventListener("click", () => output.value && copyToClipboard(output.value));

  drop.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    drop.classList.add("zai-dragover");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("zai-dragover"));
  drop.addEventListener("drop", (ev: DragEvent) => {
    ev.preventDefault();
    drop.classList.remove("zai-dragover");
    const file = [...(ev.dataTransfer?.files || [])].find((f) => f.type.startsWith("image/"));
    if (file) void processFile(file, status, output, setSectionSummary);
  });
  drop.addEventListener("paste", (ev: ClipboardEvent) => {
    const file = [...(ev.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
    if (file) void processFile(file, status, output, setSectionSummary);
  });

  body.append(drop, actions, output, status, fileInput);
}

async function processFile(
  file: File,
  status: HTMLElement,
  output: HTMLTextAreaElement,
  setSectionSummary?: (summary: string) => void,
) {
  try {
    status.textContent = isChineseLocale() ? "正在读取图片…" : "Reading image…";
    setSectionSummary?.("…");
    const dataURL = await fileToDataURL(file);
    status.textContent = isChineseLocale() ? "正在调用 AI 识别…" : "Calling AI…";
    const { latex } = await imageToLatex(dataURL);
    output.value = latex;
    copyToClipboard(latex);
    status.textContent = isChineseLocale() ? "已生成并复制到剪贴板。" : "Generated and copied to clipboard.";
    setSectionSummary?.("OK");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    status.textContent = `${isChineseLocale() ? "失败：" : "Failed: "}${msg}`;
    setSectionSummary?.("Error");
    Zotero.debug(`[Zotero AI LaTeX] ${msg}`);
  }
}

function button(body: HTMLElement, text: string) {
  const btn = body.ownerDocument!.createElement("button");
  btn.className = "zai-button";
  btn.type = "button";
  btn.textContent = text;
  return btn;
}

function isChineseLocale() {
  return String(Zotero.locale || "").toLowerCase().startsWith("zh");
}


