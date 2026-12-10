import { VERSION } from "superlight-map";
import { esc, setLang, tr, withLang, type Lang } from "../i18n";

export const REPO = "https://github.com/DYD-Tech/superlight-map";
export const SCHOLARNET = "https://scholarnet.pages.dev/";

/** Site header: brand, sections, language switch. */
export type PageId = "home" | "chart" | "map" | "family" | "roadmap" | "cookbook";

export function headerHtml(base: string, lang: Lang, current: PageId): string {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const link = (href: string, label: string, active = false) => `<a href="${withLang(href, lang)}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  return `
    <header class="s-nav">
      <a class="s-brand" href="${withLang(base, lang)}"><span class="s-brand__mark" aria-hidden="true"></span>Superlight Map</a>
      <nav aria-label="${L("站点导航", "Site")}">
        ${link(`${base}#gallery`, L("图库", "Gallery"), current === "home")}
        ${link(`${base}family.html`, L("图型族", "Families"), current === "family" || current === "chart")}
        ${link(`${base}cookbook.html`, L("示例集", "Cookbook"), current === "cookbook")}
        ${link(`${base}roadmap.html`, L("路线图", "Roadmap"), current === "roadmap")}
        ${link(`${base}map.html`, L("流向工作台", "Flow workbench"), current === "map")}
        <a href="${base}catalog.json" title="${L("机器可读的图型目录（给 AI）", "Machine-readable catalogue (for AI)")}">catalog.json</a>
        <a href="${REPO}" rel="noopener">GitHub</a>
        <button type="button" class="s-lang" data-lang-toggle aria-label="${L("切换到英文", "Switch to Chinese")}">${lang === "zh" ? "EN" : "中"}</button>
      </nav>
    </header>`;
}

export function footerHtml(lang: Lang): string {
  return `
    <footer class="s-footer">
      <span>Superlight Map v${VERSION} · MIT License</span>
      <span>${tr(lang, "底图数据：Natural Earth（公有领域）", "Basemap: Natural Earth (public domain)")}</span>
      <span>${tr(lang, "示例数值为虚构，仅作演示", "Demo values are invented")}</span>
      <a href="${REPO}" rel="noopener">github.com/DYD-Tech/superlight-map</a>
    </footer>`;
}

/** Wire the language switch: store the choice and re-mount via `remount`. */
export function bindLangToggle(root: HTMLElement, lang: Lang, remount: (lang: Lang) => void): void {
  root.querySelector<HTMLButtonElement>("[data-lang-toggle]")?.addEventListener("click", () => {
    const next: Lang = lang === "zh" ? "en" : "zh";
    setLang(next);
    const url = new URL(location.href);
    if (next === "en") url.searchParams.set("lang", "en");
    else url.searchParams.delete("lang");
    history.replaceState(null, "", url);
    remount(next);
  });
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
