import { config } from "../../package.json";
import { getPref, setPref } from "../utils/prefs";

export async function registerPrefsScripts(_window: Window) {
  addon.data.prefs = { window: _window, columns: [], rows: [] };
  ztoolkit.log("Zotero AI LaTeX preferences loaded");

  const q = <T extends HTMLElement>(suffix: string) =>
    _window.document.querySelector(
      `#zotero-prefpane-${config.addonRef}-${suffix}`,
    ) as T | null;

  const baseURL = q<HTMLInputElement>("baseURL");
  const apiKey = q<HTMLInputElement>("apiKey");
  const model = q<HTMLInputElement>("model");
  const prompt = q<HTMLTextAreaElement>("prompt");
  if (!baseURL || !apiKey || !model || !prompt) return;

  baseURL.value = String(getPref("baseURL") || "");
  apiKey.value = String(getPref("apiKey") || "");
  model.value = String(getPref("model") || "gpt-5.5");
  prompt.value = String(getPref("prompt") || "");

  const save = () => {
    setPref("baseURL", baseURL.value.trim());
    setPref("apiKey", apiKey.value.trim());
    setPref("model", model.value.trim() || "gpt-5.5");
    setPref("prompt", prompt.value.trim());
  };

  for (const el of [baseURL, apiKey, model, prompt]) {
    el.addEventListener("change", save);
    el.addEventListener("input", save);
  }
}
