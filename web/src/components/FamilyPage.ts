import { CHARTS, FAMILIES, FAMILY_INTROS, GLYPH, type FamilyId } from "../catalog/charts";
import { esc, tr, withLang, type Lang } from "../i18n";
import { card, paintThumb } from "./cards";
import { bindLangToggle, footerHtml, headerHtml } from "./shell";

export interface FamilyPage {
  family: FamilyId | null;
  painted: Map<string, number>;
  destroy(): void;
}

/** Lazily paint still thumbnails (shared by the family and roadmap pages). */
export function lazyThumbs(root: HTMLElement, theme: string, lang: Lang, painted: Map<string, number>): () => void {
  const paint = (canvas: HTMLCanvasElement) => {
    const box = canvas.parentElement!;
    const width = box.clientWidth || 360;
    const height = box.clientHeight || Math.round(width * 0.62);
    const r = paintThumb(canvas, canvas.dataset.thumb!, width, height, theme, lang);
    painted.set(canvas.dataset.thumb!, r.ms);
    canvas.dataset.paintMs = r.ms.toFixed(1);
  };
  const thumbs = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]")];
  if (typeof IntersectionObserver !== "function") {
    thumbs.forEach(paint);
    return () => undefined;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        paint(e.target as HTMLCanvasElement);
        io.unobserve(e.target);
      }
    },
    { rootMargin: "300px 0px" },
  );
  thumbs.forEach((c) => io.observe(c));
  return () => io.disconnect();
}

/**
 * Family pages (family.html?id=<family>): the question a family answers, its
 * shared design rules, how to choose a member, and every member as a card.
 * Without an id: an overview of all 11 families.
 */
export function mountFamilyPage(root: HTMLElement, lang: Lang, base: string = import.meta.env.BASE_URL, search = typeof location !== "undefined" ? location.search : ""): FamilyPage {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const raw = new URLSearchParams(search).get("id");
  const fam = FAMILIES.find((f) => f.id === raw) ?? null;
  const painted = new Map<string, number>();
  const name = (f: (typeof FAMILIES)[number]) => (lang === "zh" ? f.zh : f.en);
  const count = (id: string) => {
    const list = CHARTS.filter((c) => c.family === id);
    return { all: list.length, available: list.filter((c) => c.status === "available").length };
  };
  let body: string;
  if (!fam) {
    document.title = `${L("图型族", "Chart families")} · Superlight Map`;
    body = `
      <header class="c-head">
        <h1>${L("图型族", "Chart families")} <span>${L("Chart families", "图型族")}</span></h1>
        <p>${L("42 种图型按要回答的问题分成 11 族。先找到你的问题，再在族里挑图。", "42 chart types in 11 families, grouped by the question they answer. Find your question, then pick a chart.")}</p>
      </header>
      <ul class="f-grid">
        ${FAMILIES.map((f) => {
          const n = count(f.id);
          const intro = FAMILY_INTROS[f.id];
          return `<li class="f-tile" data-family="${f.id}"><a href="${withLang(`${base}family.html?id=${f.id}`, lang)}">
            <span class="f-tile__glyph" aria-hidden="true">${GLYPH[f.id]}</span>
            <h2>${esc(name(f))} <span>${esc(lang === "zh" ? f.en : f.zh)}</span></h2>
            <p>${esc(lang === "zh" ? intro.question.zh : intro.question.en)}</p>
            <em>${L(`${n.available} 种可用 / 共 ${n.all} 种`, `${n.available} available of ${n.all}`)}</em>
          </a></li>`;
        }).join("")}
      </ul>`;
  } else {
    const intro = FAMILY_INTROS[fam.id];
    const n = count(fam.id);
    const members = CHARTS.filter((c) => c.family === fam.id);
    document.title = `${name(fam)} · ${L("图型族", "Chart families")} · Superlight Map`;
    body = `
      <nav class="c-crumbs" aria-label="${L("位置", "Breadcrumb")}"><a href="${withLang(`${base}family.html`, lang)}">${L("图型族", "Families")}</a> › <span aria-current="page">${esc(name(fam))}</span></nav>
      <header class="c-head">
        <h1><i class="f-glyph" aria-hidden="true">${GLYPH[fam.id]}</i>${esc(name(fam))} <span>${esc(lang === "zh" ? fam.en : fam.zh)}</span></h1>
        <p class="f-question">${esc(lang === "zh" ? intro.question.zh : intro.question.en)}</p>
        <ul class="h-card__meta"><li class="h-tag h-tag--available">${L(`${n.available} 种可用`, `${n.available} available`)}</li><li>${L(`共 ${n.all} 种`, `${n.all} in total`)}</li></ul>
      </header>
      <section class="f-intro">
        <div><h2>${L("共同的设计规则", "Shared design rules")}</h2><ul>${(lang === "zh" ? intro.rules.zh : intro.rules.en).map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
        <div><h2>${L("怎么选", "How to choose")}</h2><p>${esc(lang === "zh" ? intro.choose.zh : intro.choose.en)}</p></div>
      </section>
      <ul class="h-grid f-members">${members.map((c) => card(c, base, lang)).join("")}</ul>
      <nav class="f-others" aria-label="${L("其他图型族", "Other families")}">${FAMILIES.filter((f) => f.id !== fam.id)
        .map((f) => `<a href="${withLang(`${base}family.html?id=${f.id}`, lang)}"><i aria-hidden="true">${GLYPH[f.id]}</i>${esc(name(f))} <b>${count(f.id).available}/${count(f.id).all}</b></a>`)
        .join("")}</nav>`;
  }
  root.innerHTML = `${headerHtml(base, lang, "family")}<main class="c-main">${body}</main>${footerHtml(lang)}`;
  const stop = lazyThumbs(root, "hologram", lang, painted);
  const page: FamilyPage = { family: fam?.id ?? null, painted, destroy: stop };
  bindLangToggle(root, lang, (next) => {
    page.destroy();
    Object.assign(page, mountFamilyPage(root, next, base, location.search));
  });
  return page;
}
