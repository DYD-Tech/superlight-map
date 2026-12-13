import { VERSION } from "superlight-map";
import { esc, setLang, tr, withLang, type Lang } from "../i18n";

export const REPO = "https://github.com/DYD-Tech/superlight-map";
export const SCHOLARNET = "https://scholarnet.pages.dev/";

/** The language icon of dydlab.com (globe: circle, two parallels, one meridian), copied verbatim. */
export const LANG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.2 9.4h17.6M3.2 14.6h17.6"/><path d="M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9s1.2-6.5 3.7-9Z"/></svg>';

/** Site header: brand, sections, language picker (same pattern as dydlab.com). */
export type PageId = "home" | "chart" | "map" | "family" | "roadmap" | "cookbook";

/** The language picker: dydlab.com's globe button with a two-item menu. */
export function langPickerHtml(lang: Lang): string {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const option = (value: Lang, label: string) => `<button type="button" data-lang-set="${value}" lang="${value === "zh" ? "zh-CN" : "en"}"${lang === value ? ' aria-current="true"' : ""}>${label}</button>`;
  return `<details class="s-langpicker">
          <summary aria-label="${L("选择语言", "Choose language")}" title="${L("选择语言", "Choose language")}">${LANG_ICON}</summary>
          <div class="s-langpicker__menu" role="group" aria-label="${L("选择语言", "Choose language")}">
            ${option("zh", "简体中文")}
            ${option("en", "English")}
          </div>
        </details>`;
}

export function headerHtml(base: string, lang: Lang, current: PageId): string {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const link = (href: string, label: string, active = false) => `<a href="${withLang(href, lang)}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  return `
    <a class="s-skip" href="#main">${L("跳到正文", "Skip to content")}</a>
    <header class="s-nav">
      <a class="s-brand" href="${withLang(base, lang)}" aria-label="Superlight Map ${L("首页", "home")}"><span class="s-brand__mark" aria-hidden="true"></span>Superlight Map</a>
      <nav aria-label="${L("站点导航", "Site")}">
        ${link(`${base}#gallery`, L("图库", "Gallery"), current === "home")}
        ${link(`${base}family.html`, L("图型族", "Families"), current === "family" || current === "chart")}
        ${link(`${base}cookbook.html`, L("示例集", "Cookbook"), current === "cookbook")}
        ${link(`${base}roadmap.html`, L("路线图", "Roadmap"), current === "roadmap")}
        ${link(`${base}map.html`, L("流向工作台", "Flow workbench"), current === "map")}
        <a href="${base}catalog.json" title="${L("给 AI 读的机器可读图型目录", "The machine-readable catalogue, for AI")}">catalog.json</a>
        <a href="${REPO}" rel="noopener">GitHub</a>
      </nav>
      ${langPickerHtml(lang)}
    </header>`;
}

export function footerHtml(lang: Lang): string {
  return `
    <footer class="s-footer">
      <span class="s-footer__brand"><b>Superlight Map</b> v${VERSION} · ${tr(lang, "把地图画好", "Maps, drawn well")}</span>
      <span>${tr(lang, "MIT 许可", "MIT licence")}</span>
      <span>${tr(lang, "底图：Natural Earth（公有领域）", "Basemap: Natural Earth (public domain)")}</span>
      <span>${tr(lang, "示例数据均为虚构，仅作演示", "All sample data is fictional")}</span>
      <a href="${REPO}" rel="noopener">github.com/DYD-Tech/superlight-map</a>
    </footer>`;
}

/**
 * Wire the language picker: choose a language, store it (localStorage and, for
 * English, ?lang=en in the address bar), then re-mount the page via `remount`.
 */
export function bindLangToggle(root: HTMLElement, lang: Lang, remount: (lang: Lang) => void): void {
  const picker = root.querySelector<HTMLDetailsElement>(".s-langpicker");
  if (!picker) return;
  const menu = picker.querySelector<HTMLElement>(".s-langpicker__menu");
  const placeMenu = () => {
    if (!menu || !picker.open) return;
    menu.style.left = "";
    menu.style.right = "";
    const margin = 8;
    const pr = picker.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    if (mr.left < margin) {
      menu.style.left = "0";
      menu.style.right = "auto";
      const after = menu.getBoundingClientRect();
      if (after.right > window.innerWidth - margin) {
        menu.style.left = `${Math.max(margin, window.innerWidth - after.width - margin) - pr.left}px`;
      }
    } else if (mr.right > window.innerWidth - margin) {
      menu.style.left = `${Math.max(margin, window.innerWidth - mr.width - margin) - pr.left}px`;
      menu.style.right = "auto";
    }
  };
  const close = () => {
    picker.open = false;
  };
  const onDocClick = (e: Event) => {
    if (!picker.contains(e.target as Node)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && picker.open) {
      close();
      picker.querySelector("summary")?.focus();
    }
  };
  picker.addEventListener("toggle", placeMenu);
  window.addEventListener("resize", placeMenu);
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onKey);
  for (const button of picker.querySelectorAll<HTMLButtonElement>("[data-lang-set]")) {
    button.addEventListener("click", () => {
      const next = button.dataset.langSet as Lang;
      if (next === lang) return close();
      window.removeEventListener("resize", placeMenu);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
      setLang(next);
      const url = new URL(location.href);
      if (next === "en") url.searchParams.set("lang", "en");
      else url.searchParams.delete("lang");
      history.replaceState(null, "", url);
      remount(next);
      // The page is re-rendered; put focus back on the picker so keyboard users keep their place.
      root.querySelector<HTMLElement>(".s-langpicker summary")?.focus();
    });
  }
}

/** Copy buttons: `data-copy-target` = id of a <code> element. */
export function bindCopy(root: HTMLElement, lang: Lang): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-copy-target]")) {
    button.addEventListener("click", () => {
      const text = root.querySelector(`#${button.dataset.copyTarget}`)?.textContent ?? "";
      void navigator.clipboard?.writeText(text).then(
        () => {
          button.textContent = tr(lang, "已复制", "Copied");
          setTimeout(() => (button.textContent = tr(lang, "复制", "Copy")), 1500);
        },
        () => undefined,
      );
    });
  }
}
