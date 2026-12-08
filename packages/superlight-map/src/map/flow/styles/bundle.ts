import { arcControl, branch, fanBends, offsetPolyline, pointAt, quadPoints, screenClusters, sideControl, trimPolyline, withAlpha } from "../geometry";
import { DIM, scenePath, strokePolyline, type Rect } from "../prepare";
import type { FlowPath, Link, Point } from "../types";
import type { LineStyleDef } from "./context";

interface Member {
  link: Link;
  start: Point;
  end: Point;
  /** True when the link's hub end sits in the bundle's first region. */
  forward: boolean;
}

interface Bundle {
  from: number;
  to: number;
  h0: Point;
  h1: Point;
  members: Member[];
  collab: number;
  cite: number;
}

/**
 * 汇流束: institutions are grouped into on-screen regions and every link
 * between the same two regions shares one trunk, so a crowded fan becomes a
 * few readable corridors. A trunk is a two-lane road: co-authorship and
 * citation run side by side, each lane as wide as its summed weight, inside
 * one sea-coloured casing. Branches leave the trunk at a junction disc and
 * curve tangentially into each institution. The heaviest trunks carry their
 * paper count. Region size is fixed on the globe, so zooming in splits them.
 */
export const bundleStyle: LineStyleDef = {
  id: "bundle",
  label: "汇流束",
  title: "汇流束 · Bundle",
  description: "按区域汇成干线：合作与引用并行双车道、宽度为合计权重，分支切线汇入，交汇处设节点盘并标注篇数",
  animated: false,
  markers: "crisp",
  draw({ ctx, flow, links, zoom, focus, radius }) {
    ctx.globalCompositeOperation = "source-over";
    const regionRadius = 64 * 2 ** Math.max(0, zoom - 2);
    const ends = new Map<string, { id: string; p: Point; weight: number; home: boolean }>();
    for (const link of links) {
      for (const [id, p, home] of [
        [link.hubId, link.a, link.hubHome],
        [link.otherId, link.b, false],
      ] as const) {
        const cur = ends.get(id);
        if (cur) cur.weight += link.edge.weight;
        else ends.set(id, { id, p, weight: link.edge.weight, home: Boolean(home) });
      }
    }
    const clusters = screenClusters([...ends.values()], regionRadius);
    const bundles = new Map<string, Bundle>();
    const local: Link[] = [];
    for (const link of links) {
      const ca = clusters.get(link.hubId)!;
      const cb = clusters.get(link.otherId)!;
      if (ca.index === cb.index) {
        local.push(link);
        continue;
      }
      const forward = ca.index < cb.index;
      const [c0, c1] = forward ? [ca, cb] : [cb, ca];
      const id = `${c0.index}|${c1.index}`;
      const bundle = bundles.get(id) ?? { from: c0.index, to: c1.index, h0: c0.hub, h1: c1.hub, members: [], collab: 0, cite: 0 };
      bundle.members.push({ link, start: forward ? link.a : link.b, end: forward ? link.b : link.a, forward });
      if (link.edge.kind === "collaboration") bundle.collab += link.edge.weight;
      else bundle.cite += link.edge.weight;
      bundles.set(id, bundle);
    }
    const list = [...bundles.values()];
    const bends = fanBends(
      list.map((b) => ({ hub: String(b.from), a: b.h0, b: b.h1, weight: b.collab + b.cite })),
      flow.curvature * 0.4,
      flow.curvature * 0.8,
    );
    const maxWeight = Math.max(1, ...list.map((b) => Math.max(b.collab, b.cite)));
    const laneWidth = (weight: number) => (weight > 0 ? 1.6 + Math.sqrt(weight / maxWeight) * 8.5 : 0);
    const GAP = 1.2;
    const paths: FlowPath[] = [];
    const reserved: Rect[] = [];

    interface Trunk {
      bundle: Bundle;
      mid: Point[];
      total: number;
      lanes: { kind: "collaboration" | "citation"; offset: number; width: number }[];
      p0: Point;
      p1: Point;
      state: 0 | 1 | 2;
      fade: number;
    }
    const trunks: Trunk[] = [];
    const branches: { link: Link; pts: Point[]; state: 0 | 1 | 2 }[] = [];

    list.forEach((bundle, i) => {
      const trunk = quadPoints(bundle.h0, sideControl(bundle.h0, bundle.h1, bends[i]), bundle.h1, 48);
      const len = Math.hypot(bundle.h1.x - bundle.h0.x, bundle.h1.y - bundle.h0.y) || 1;
      const branchy0 = bundle.members.some((m) => Math.hypot(m.start.x - bundle.h0.x, m.start.y - bundle.h0.y) > 2);
      const branchy1 = bundle.members.some((m) => Math.hypot(m.end.x - bundle.h1.x, m.end.y - bundle.h1.y) > 2);
      const j0 = branchy0 ? Math.min(0.3, (regionRadius * 0.9) / len) : 0;
      const j1 = branchy1 ? 1 - Math.min(0.3, (regionRadius * 0.9) / len) : 1;
      const p0 = pointAt(trunk, j0);
      const p1 = pointAt(trunk, j1);
      const mid = [p0.p, ...trunk.slice(p0.index + 1, p1.index + 1), p1.p];
      const wc = laneWidth(bundle.collab);
      const wt = laneWidth(bundle.cite);
      const total = wc + wt + (wc && wt ? GAP : 0);
      const lanes: Trunk["lanes"] = [];
      if (wc) lanes.push({ kind: "collaboration", offset: -total / 2 + wc / 2, width: wc });
      if (wt) lanes.push({ kind: "citation", offset: total / 2 - wt / 2, width: wt });
      // With a focus, every trunk recedes; focused links are redrawn on top along their own route.
      const state: Trunk["state"] = focus ? 0 : 1;
      const fade = Math.max(...bundle.members.map((m) => m.link.fade));
      trunks.push({ bundle, mid, total, lanes, p0: p0.p, p1: p1.p, state, fade });
      for (const m of bundle.members) {
        const lane = lanes.find((l) => l.kind === m.link.edge.kind)!;
        const n0 = offsetPolyline(mid, lane.offset);
        const head = branch(m.start, n0[0], p0.tangent, -1);
        const tail = branch(m.end, n0[n0.length - 1], p1.tangent, 1);
        if (head.length > 2) branches.push({ link: m.link, pts: head, state: m.link.state });
        if (tail.length > 2) branches.push({ link: m.link, pts: tail, state: m.link.state });
        const route = [...head, ...n0, ...[...tail].reverse()];
        paths.push(scenePath(m.link, m.forward ? route : route.reverse()));
      }
    });

    const alphaOf = (state: 0 | 1 | 2, fade: number) => (state === 0 ? DIM * 1.6 : 1) * Math.min(1, Math.max(0.35, fade * 1.4));
    const endGap = (pts: Point[], link: Link) => {
      const id = Math.hypot(pts[0].x - link.a.x, pts[0].y - link.a.y) < 0.5 ? link.hubId : link.otherId;
      return trimPolyline(pts, radius(id) + 2, 0);
    };

    // Branches underneath the trunks, so every junction is covered cleanly.
    ctx.lineCap = "round";
    for (const pass of ["casing", "line"] as const) {
      for (const { link, pts, state } of branches) {
        const line = endGap(pts, link);
        if (line.length < 2) continue;
        const w = 0.8 + link.share * 1.6;
        ctx.globalAlpha = alphaOf(state, link.fade);
        ctx.strokeStyle = pass === "casing" ? flow.sea : withAlpha(link.color, 0.85);
        ctx.lineWidth = pass === "casing" ? w + 2 : w;
        strokePolyline(ctx, line);
      }
    }
    // Links inside one region: short arcs.
    for (const link of local) {
      const pts = quadPoints(link.a, arcControl(link.a, link.b, 0.3), link.b, 16);
      paths.push(scenePath(link, pts));
      const line = trimPolyline(pts, radius(link.hubId) + 2, radius(link.otherId) + 2);
      if (line.length < 2) continue;
      const w = 0.8 + link.share * 1.6;
      ctx.globalAlpha = alphaOf(link.state, link.fade);
      ctx.strokeStyle = flow.sea;
      ctx.lineWidth = w + 2;
      strokePolyline(ctx, line);
      ctx.strokeStyle = withAlpha(link.color, 0.85);
      ctx.lineWidth = w;
      strokePolyline(ctx, line);
    }
    // Trunks: wide first so narrow corridors read on top; focused last.
    const ordered = [...trunks].sort((x, y) => Number(x.state === 2) - Number(y.state === 2) || y.total - x.total);
    for (const t of ordered) {
      ctx.globalAlpha = alphaOf(t.state, t.fade);
      ctx.lineCap = "butt";
      ctx.strokeStyle = flow.sea;
      ctx.lineWidth = t.total + 3;
      strokePolyline(ctx, t.mid);
      for (const lane of t.lanes) {
        const color = lane.kind === "collaboration" ? flow.roles.collaborator : flow.roles.citation;
        const pts = offsetPolyline(t.mid, lane.offset);
        ctx.strokeStyle = withAlpha(color, 0.9);
        ctx.lineWidth = lane.width;
        strokePolyline(ctx, pts);
        // A fine light centre line gives each lane a machined, engineered edge.
        if (lane.width >= 3) {
          ctx.strokeStyle = withAlpha(flow.sourceTint, 0.35);
          ctx.lineWidth = Math.max(0.6, lane.width * 0.16);
          strokePolyline(ctx, pts);
        }
      }
      // Junction discs where branches split off.
      ctx.lineCap = "round";
      for (const p of [t.p0, t.p1]) {
        const r = t.total / 2 + 1.6;
        ctx.fillStyle = flow.sea;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = withAlpha(flow.sourceTint, 0.75);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Focused links on top, along their full bundled route.
    ctx.lineCap = "round";
    for (const path of paths) {
      if (path.state !== 2) continue;
      const link = links.find((l) => l.key === path.key)!;
      const line = trimPolyline(path.pts, radius(link.hubId) + 2, radius(link.otherId) + 2);
      if (line.length < 2) continue;
      const w = 1.4 + link.share * 2.4;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = flow.sea;
      ctx.lineWidth = w + 2.4;
      strokePolyline(ctx, line);
      ctx.strokeStyle = link.color;
      ctx.lineWidth = w;
      strokePolyline(ctx, line);
    }
    // Paper counts on the heaviest trunks.
    ctx.globalAlpha = 1;
    ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const heavy = [...trunks].filter((t) => t.state !== 0).sort((x, y) => y.bundle.collab + y.bundle.cite - (x.bundle.collab + x.bundle.cite)).slice(0, 4);
    for (const t of heavy) {
      const m = pointAt(t.mid, 0.5);
      const text = String(t.bundle.collab + t.bundle.cite);
      const w = ctx.measureText(text).width + 8;
      const h = 13;
      const rect = { x: m.p.x - w / 2, y: m.p.y - h / 2, w, h };
      if (reserved.some((r) => rect.x < r.x + r.w && r.x < rect.x + rect.w && rect.y < r.y + r.h && r.y < rect.y + rect.h)) continue;
      reserved.push(rect);
      ctx.fillStyle = flow.sea;
      ctx.strokeStyle = withAlpha(flow.sourceTint, 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rect.x + 4, rect.y);
      ctx.arcTo(rect.x + w, rect.y, rect.x + w, rect.y + h, 4);
      ctx.arcTo(rect.x + w, rect.y + h, rect.x, rect.y + h, 4);
      ctx.arcTo(rect.x, rect.y + h, rect.x, rect.y, 4);
      ctx.arcTo(rect.x, rect.y, rect.x + w, rect.y, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = flow.sourceTint;
      ctx.fillText(text, m.p.x, m.p.y + 0.5);
    }
    ctx.globalAlpha = 1;
    return { paths, reserved };
  },
};
