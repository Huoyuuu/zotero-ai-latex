import { getPref } from "../utils/prefs";

export interface VisionResult {
  latex: string;
  raw: unknown;
}

export async function imageToLatex(dataURL: string): Promise<VisionResult> {
  const baseURL = normalizeBaseURL(String(getPref("baseURL") || ""));
  const apiKey = String(getPref("apiKey") || "").trim();
  const model = String(getPref("model") || "gpt-5.5").trim() || "gpt-5.5";
  const prompt = String(getPref("prompt") || defaultPrompt()).trim() || defaultPrompt();

  if (!baseURL) throw new Error("请先在插件设置中填写 BASEURL");
  if (!apiKey) throw new Error("请先在插件设置中填写 APIKEY");

  const resp = await fetch(`${baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataURL } },
          ],
        },
      ],
      temperature: 0,
    }),
  });

  const raw = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = (raw as any)?.error?.message || resp.statusText || `HTTP ${resp.status}`;
    throw new Error(msg);
  }

  const latex = cleanLatex(String((raw as any)?.choices?.[0]?.message?.content || ""));
  if (!latex) throw new Error("模型没有返回 LaTeX 内容");
  return { latex, raw };
}

function normalizeBaseURL(url: string) {
  return url.trim().replace(/\/+$/, "");
}

function cleanLatex(text: string) {
  return text
    .trim()
    .replace(/^```(?:latex|tex)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

function defaultPrompt() {
  return "You are an OCR assistant specialized in mathematical formulas. Convert the formula in the image to LaTeX. Return only LaTeX code. Do not wrap it in Markdown. If the image contains multiple formulas, return them one per line.";
}

export async function fileToDataURL(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

export function copyToClipboard(text: string) {
  const helper = (Components.classes as any)["@mozilla.org/widget/clipboardhelper;1"].getService(
    Components.interfaces.nsIClipboardHelper,
  ) as nsIClipboardHelper;
  helper.copyString(text);
}
