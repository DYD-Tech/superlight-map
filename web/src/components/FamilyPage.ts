import { CHARTS, FAMILIES, FAMILY_INTROS, GLYPH, type FamilyId } from "../catalog/charts";
import { bilingual, esc, setMeta, tr, withLang, type Lang } from "../i18n";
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
    setMeta(lang, `${L("图型族", "Chart families")} · Superlight Map`, L(`${CHARTS.length} 种地图图型，按要回答的问题分成 ${FAMILIES.length} 族：点、密度、区域、流向、网络、路径、时间、三维、标注、特殊视角与组合。`, `${CHARTS.length} map chart types in ${FAMILIES.length} families, grouped by the question each answers: points, density, areas, flows, networks, routes, time, 3D, annotation, special views and composites.`));
    body = `
      <header class="c-head">
        <h1>${bilingual(lang, "图型族", "Chart families")}</h1>
        <p>${L(`${CHARTS.length} 种图型，按要回答的问题分成 ${FAMILIES.length} 族。先想清楚你要回答什么，再去族里挑图。`, `${CHARTS.length} chart types in ${FAMILIES.length} families, grouped by the question each one answers. Decide what you need to answer, then pick a chart.`)}</p>
      </header>
      <ul class="f-grid">
        ${FAMILIES.map((f) => {
          const n = count(f.id);
          const intro = FAMILY_INTROS[f.id];
          return `<li class="f-tile" data-family="${f.id}"><a href="${withLang(`${base}family.html?id=${f.id}`, lang)}">
            <span class="f-tile__glyph" aria-hidden="true">${GLYPH[f.id]}</span>
            <h2>${esc(name(f))}${lang === "zh" ? ` <span>${esc(f.en)}</span>` : ""}</h2>
            <p>${esc(lang === "zh" ? intro.question.zh : intro.question.en)}</p>
            <em>${n.available === n.all ? L(`共 ${n.all} 种，全部可用`, `${n.all} charts, all available`) : L(`${n.available} 种可用 / 共 ${n.all} 种`, `${n.available} of ${n.all} available`)}</em>
          </a></li>`;
        }).join("")}
      </ul>`;
  } else {
    const intro = FAMILY_INTROS[fam.id];
    const n = count(fam.id);
    const members = CHARTS.filter((c) => c.family === fam.id);
    setMeta(lang, `${name(fam)} · ${L("图型族", "Chart families")} · Superlight Map`, `${name(fam)}: ${lang === "zh" ? intro.question.zh : intro.question.en} ${L(`${n.all} 种图型，附共同的设计规则和选图建议。`, `${n.all} chart types, with shared design rules and advice on choosing.`)}`);
    body = `
      <nav class="c-crumbs" aria-label="${L("位置", "Breadcrumb")}"><a href="${withLang(`${base}family.html`, lang)}">${L("图型族", "Families")}</a> › <span aria-current="page">${esc(name(fam))}</span></nav>
      <header class="c-head">
        <h1><i class="f-glyph" aria-hidden="true">${GLYPH[fam.id]}</i>${esc(name(fam))}${lang === "zh" ? ` <span>${esc(fam.en)}</span>` : ""}</h1>
        <p class="f-question">${esc(lang === "zh" ? intro.question.zh : intro.question.en)}</p>
        <ul class="h-card__meta"><li class="h-tag h-tag--available">${L(`${n.available} 种可用`, `${n.available} available`)}</li>${n.available === n.all ? "" : `<li>${L(`共 ${n.all} 种`, `${n.all} in total`)}</li>`}</ul>
      </header>
      <section class="f-intro">
        <div><h2>${L("共同的设计规则", "Shared design rules")}</h2><ul>${(lang === "zh" ? intro.rules.zh : intro.rules.en).map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
        <div><h2>${L("怎么选", "Choosing a chart")}</h2><p>${esc(lang === "zh" ? intro.choose.zh : intro.choose.en)}</p></div>
      </section>
      <ul class="h-grid f-members">${members.map((c) => card(c, base, lang)).join("")}</ul>
      <nav class="f-others" aria-label="${L("其他图型族", "Other families")}">${FAMILIES.filter((f) => f.id !== fam.id)
        .map((f) => `<a href="${withLang(`${base}family.html?id=${f.id}`, lang)}"><i aria-hidden="true">${GLYPH[f.id]}</i>${esc(name(f))} <b>${count(f.id).available}/${count(f.id).all}</b></a>`)
        .join("")}</nav>`;
  }
  root.innerHTML = `${headerHtml(base, lang, "family")}<main id="main" class="c-main">${body}</main>${footerHtml(lang)}`;
  const stop = lazyThumbs(root, "hologram", lang, painted);
  const page: FamilyPage = { family: fam?.id ?? null, painted, destroy: stop };
  bindLangToggle(root, lang, (next) => {
    page.destroy();
    Object.assign(page, mountFamilyPage(root, next, base, location.search));
  });
  return page;
}
