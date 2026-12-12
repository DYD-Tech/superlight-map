import { CHARTS } from "../catalog/charts";
import { BACKLOG, DECISIONS, MILESTONES } from "../catalog/roadmap";
import { bilingual, esc, setMeta, tr, withLang, type Lang } from "../i18n";
import { REPO, bindLangToggle, footerHtml, headerHtml } from "./shell";

export interface RoadmapPage {
  destroy(): void;
}

/** roadmap.html: milestones with their charts and status, counted from the registry; decisions; backlog. */
export function mountRoadmapPage(root: HTMLElement, lang: Lang, base: string = import.meta.env.BASE_URL): RoadmapPage {
  const L = (zh: string, en: string) => tr(lang, zh, en);
  const T = (b: { zh: string; en: string }) => esc(lang === "zh" ? b.zh : b.en);
  const total = CHARTS.length;
  const done = CHARTS.filter((c) => c.status === "available").length;
  setMeta(lang, `${L("路线图", "Roadmap")} · Superlight Map`, L(`Superlight Map 按里程碑交付，不承诺日期。目前 ${done} / ${total} 种图型已可用，附已定的方向与待办。`, `Superlight Map ships by milestone, with no promised dates. ${done} of ${total} chart types are available today, along with the decisions made and the backlog.`));
  const sections = MILESTONES.map((m) => {
    const list = CHARTS.filter((c) => c.milestone === m.id);
    const ok = list.filter((c) => c.status === "available").length;
    const state = ok === list.length ? "done" : ok > 0 ? "active" : "todo";
    const stateLabel = { done: L("已完成", "Done"), active: L("进行中", "In progress"), todo: L("未开始", "Not started") }[state];
    return `<section class="r-ms r-ms--${state}" id="${m.id}" aria-labelledby="ms-${m.id}">
      <header><h2 id="ms-${m.id}"><b>${m.id}</b> ${T(m.title)}</h2><span class="r-state">${stateLabel} · ${ok}/${list.length}</span></header>
      <div class="r-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${ok}" aria-label="${m.id}"><i style="--p:${list.length ? ok / list.length : 0}"></i></div>
      <dl><div><dt>${L("目标", "Goal")}</dt><dd>${T(m.goal)}</dd></div><div><dt>${L("出口标准", "Exit criteria")}</dt><dd>${T(m.exit)}</dd></div></dl>
      <ul class="r-charts">${list
        .map((c) => `<li class="r-chart r-chart--${c.status}" data-chart="${c.id}"><a href="${withLang(`${base}chart.html?type=${c.id}`, lang)}">${esc(lang === "zh" ? c.name.zh : c.name.en)}</a><span class="h-tag h-tag--${c.status}">${c.status === "available" ? L("可用", "Available") : L("规划中", "Planned")}</span><em>${c.priority}</em></li>`)
        .join("")}</ul>
    </section>`;
  }).join("");
  root.innerHTML = `${headerHtml(base, lang, "roadmap")}
    <main id="main" class="c-main">
      <header class="c-head">
        <h1>${bilingual(lang, "路线图", "Roadmap")}</h1>
        <p>${L(`按里程碑交付，不承诺具体日期。目前 ${done} / ${total} 种图型已可用；进度由图型注册表生成，与图库保持一致。`, `Work ships by milestone, with no promised dates. ${done} of ${total} chart types are available today; progress is counted from the chart registry, so it always matches the gallery.`)}</p>
        <div class="r-bar r-bar--total" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${L("总进度", "Overall")}"><i style="--p:${done / total}"></i></div>
      </header>
      ${sections}
      <section class="r-side">
        <div><h2>${L("已定的方向", "Decisions so far")}</h2><ul class="r-decisions">${DECISIONS.map((d) => `<li><b>${d.id}</b>${T(d)}</li>`).join("")}</ul></div>
        <div><h2>${L("待办（未排期）", "Backlog (unscheduled)")}</h2><ul>${BACKLOG.map((b) => `<li>${T(b)}</li>`).join("")}</ul>
        <p><a class="s-btn" href="${REPO}/issues" rel="noopener">${L("告诉我们你还需要哪种图", "Tell us which chart you need next")}</a></p></div>
      </section>
    </main>${footerHtml(lang)}`;
  const page: RoadmapPage = { destroy: () => undefined };
  bindLangToggle(root, lang, (next) => Object.assign(page, mountRoadmapPage(root, next, base)));
  return page;
}
