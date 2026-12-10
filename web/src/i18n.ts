/**
 * Bilingual site (D1): Chinese first, English terms kept, full English via
 * ?lang=en or the 中 / EN switch (remembered in localStorage).
 */
export type Lang = "zh" | "en";
export const LANG_KEY = "slm-lang";

export function getLang(): Lang {
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    /* no storage */
  }
  return "zh";
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* no storage */
  }
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
}

/** Pick the string for the language. */
export const tr = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

/** Keep ?lang=en on internal links when English is on. */
export function withLang(href: string, lang: Lang): string {
  if (lang === "zh") return href;
  const [path, hash] = href.split("#");
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}lang=en${hash !== undefined ? `#${hash}` : ""}`;
}

export const esc = (text: string) => text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
