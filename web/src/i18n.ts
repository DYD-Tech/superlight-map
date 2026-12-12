/**
 * Bilingual site (D1): Chinese first, full English via ?lang=en or the globe
 * language picker in the header (the same icon and menu as dydlab.com; the
 * choice is remembered in localStorage and mirrored in <html lang>).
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

/** Mirror the language in <html lang> without remembering it (a shared ?lang=en link must not stick). */
export function applyLang(lang: Lang): void {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
}

/** The reader's explicit choice: remember it and apply it. */
export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* no storage */
  }
  applyLang(lang);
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

/** A heading: Chinese pages keep the English term beside it, English pages stay clean. */
export function bilingual(lang: Lang, zh: string, en: string): string {
  return lang === "zh" ? `${zh} <span>${en}</span>` : en;
}

/** Keep <title>, description and Open Graph tags in the page language. */
export function setMeta(lang: Lang, title: string, description: string): void {
  if (typeof document === "undefined") return;
  document.title = title;
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  const head = document.head;
  let meta = head.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "description";
    head.appendChild(meta);
  }
  meta.content = description;
  for (const [attr, value] of [["og:title", title], ["og:description", description]] as const) {
    let tag = head.querySelector<HTMLMetaElement>(`meta[property="${attr}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute("property", attr);
      head.appendChild(tag);
    }
    tag.content = value;
  }
}
