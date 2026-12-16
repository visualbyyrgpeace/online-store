"use client";

import { useEffect, useRef } from "react";
import type { Obj, Viewer } from "@/lib/studio-3d";

/**
 * Viền "kiến bò": nét đứt đen chạy quanh vùng nhãn đang trỏ vào (thay cho kiểu tô xanh).
 * Vẽ trên một canvas 2D đè lên khung 3D nên không đổi vật liệu và không dính vào ảnh xuất.
 */
type Edge = { a: number; b: number; tris: number[] };
type Topo = { pos: number[]; tris: number[]; edges: Edge[] };

/** Gộp đỉnh trùng vị trí rồi lập danh sách cạnh (làm một lần cho mỗi mesh). */
function topology(mesh: Obj): Topo | null {
  const p = mesh.geometry?.attributes?.position;
  if (!p) return null;
  const arr = p.array;
  let span = 0;
  for (let i = 0; i < p.count * p.itemSize; i++) span = Math.max(span, Math.abs(arr[i] ?? 0));
  const q = 1e5 / (span || 1);
  const ids = new Map<string, number>();
  const pos: number[] = [];
  const remap: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x = 0, y = 0, z = 0] = [arr[i * p.itemSize], arr[i * p.itemSize + 1], arr[i * p.itemSize + 2]];
    const key = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = pos.length / 3;
      ids.set(key, id);
      pos.push(x, y, z);
    }
    remap.push(id);
  }
  const index = mesh.geometry?.index?.array;
  const count = index ? index.length : p.count;
  const tris: number[] = [];
  const edges = new Map<string, Edge>();
  for (let i = 0; i + 2 < count; i += 3) {
    const v = [0, 1, 2].map((k) => remap[index ? (index[i + k] ?? 0) : i + k] ?? 0) as [number, number, number];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const t = tris.length / 3;
    tris.push(...v);
    for (let k = 0; k < 3; k++) {
      const a = v[k] ?? 0;
      const b = v[(k + 1) % 3] ?? 0;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const e = edges.get(key);
      if (e) e.tris.push(t);
      else edges.set(key, { a, b, tris: [t] });
    }
  }
  return { pos, tris, edges: [...edges.values()] };
}

/** Cạnh viền của phần đang nhìn thấy, nối thành đường liền để nét đứt chạy đều. */
function outlinePaths(topo: Topo, m: ArrayLike<number>, w: number, h: number): number[][] {
  const n = topo.pos.length / 3;
  const xy = new Float32Array(n * 2);
  const behind = new Uint8Array(n); // đỉnh nằm sau / sát mặt phẳng camera: phép chiếu bị lật, không dùng được
  for (let i = 0; i < n; i++) {
    const x = topo.pos[i * 3] ?? 0;
    const y = topo.pos[i * 3 + 1] ?? 0;
    const z = topo.pos[i * 3 + 2] ?? 0;
    const e = (k: number) => m[k] ?? 0;
    const cw = e(3) * x + e(7) * y + e(11) * z + e(15);
    if (cw <= 1e-4) behind[i] = 1;
    const k = cw > 1e-4 ? cw : 1;
    xy[i * 2] = (((e(0) * x + e(4) * y + e(8) * z + e(12)) / k + 1) / 2) * w;
    xy[i * 2 + 1] = ((1 - (e(1) * x + e(5) * y + e(9) * z + e(13)) / k) / 2) * h;
  }
  const X = (i: number) => xy[i * 2] ?? 0;
  const Y = (i: number) => xy[i * 2 + 1] ?? 0;
  const front: boolean[] = [];
  const bad: boolean[] = []; // tam giác không dùng được (có đỉnh sau camera) hoặc gần như thẳng hàng trên màn hình
  for (let t = 0; t < topo.tris.length; t += 3) {
    const a = topo.tris[t] ?? 0;
    const b = topo.tris[t + 1] ?? 0;
    const c = topo.tris[t + 2] ?? 0;
    const area = (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
    front.push(area < 0);
    bad.push(!!(behind[a] || behind[b] || behind[c]) || Math.abs(area) < 1e-3);
  }
  const links = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    const l = links.get(a);
    if (l) l.push(b);
    else links.set(a, [b]);
  };
  for (const e of topo.edges) {
    const t0 = e.tris[0] ?? 0;
    const t1 = e.tris[1] ?? 0;
    if (bad[t0] || (e.tris.length > 1 && bad[t1])) continue;
    const f0 = front[t0];
    const show = e.tris.length === 1 ? f0 : f0 !== front[t1];
    if (show) {
      link(e.a, e.b);
      link(e.b, e.a);
    }
  }
  const paths: number[][] = [];
  const take = (a: number) => {
    const b = links.get(a)?.pop();
    if (b === undefined) return undefined;
    const back = links.get(b);
    back?.splice(back.indexOf(a), 1);
    return b;
  };
  // đi từ đầu hở trước, sau đó tới các vòng khép kín
  const starts = [...links.keys()].sort((a, b) => ((links.get(b)?.length ?? 0) % 2) - ((links.get(a)?.length ?? 0) % 2));
  for (const s of starts) {
    while (links.get(s)?.length) {
      const path = [X(s), Y(s)];
      for (let at = take(s); at !== undefined; at = take(at)) path.push(X(at), Y(at));
      paths.push(path);
    }
  }
  return tidy(paths);
}

const JOIN_PX = 3; // hai đầu nét cách nhau ≤ ngần này (px) thì nối lại thành một nét liền
const MIN_PATH_PX = 36; // nét ngắn hơn (px) là vụn do mặt gần song song với tia nhìn: bỏ
const SIMPLIFY_PX = 0.8; // dung sai làm trơn đường (px)

const pathLength = (p: number[]) => {
  let d = 0;
  for (let i = 2; i < p.length; i += 2) d += Math.hypot((p[i] ?? 0) - (p[i - 2] ?? 0), (p[i + 1] ?? 0) - (p[i - 1] ?? 0));
  return d;
};

/** Nối các nét có đầu / cuối gần nhau (nét bị đứt do đỉnh lệch vài điểm ảnh). */
function joinPaths(paths: number[][]): number[][] {
  const used = new Array<boolean>(paths.length).fill(false);
  const out: number[][] = [];
  for (let i = 0; i < paths.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let cur = (paths[i] ?? []).slice();
    for (let again = true; again; ) {
      again = false;
      const ex = cur[cur.length - 2] ?? 0;
      const ey = cur[cur.length - 1] ?? 0;
      for (let j = 0; j < paths.length; j++) {
        if (used[j]) continue;
        const q = paths[j] ?? [];
        if (q.length < 4) continue;
        const last = q.length - 2;
        if (Math.hypot(ex - (q[0] ?? 0), ey - (q[1] ?? 0)) <= JOIN_PX) {
          cur = cur.concat(q.slice(2));
        } else if (Math.hypot(ex - (q[last] ?? 0), ey - (q[last + 1] ?? 0)) <= JOIN_PX) {
          for (let k = last - 2; k >= 0; k -= 2) cur.push(q[k] ?? 0, q[k + 1] ?? 0);
        } else continue;
        used[j] = true;
        again = true;
        break;
      }
    }
    out.push(cur);
  }
  return out;
}

/** Làm trơn đường (Ramer–Douglas–Peucker) để bỏ răng cưa nhỏ, nét đứt chạy đều hơn. */
function simplify(p: number[]): number[] {
  const n = p.length / 2;
  if (n < 3) return p;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const ax = p[a * 2] ?? 0;
    const ay = p[a * 2 + 1] ?? 0;
    const dx = (p[b * 2] ?? 0) - ax;
    const dy = (p[b * 2 + 1] ?? 0) - ay;
    const len = Math.hypot(dx, dy);
    let far = -1;
    let best = SIMPLIFY_PX;
    for (let i = a + 1; i < b; i++) {
      const px = (p[i * 2] ?? 0) - ax;
      const py = (p[i * 2 + 1] ?? 0) - ay;
      const d = len > 1e-6 ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2] ?? 0, p[i * 2 + 1] ?? 0);
  return out;
}

function tidy(paths: number[][]): number[][] {
  const joined = paths.length <= 400 ? joinPaths(paths) : paths;
  return joined.filter((p) => p.length >= 4 && pathLength(p) >= MIN_PATH_PX).map(simplify);
}

/** Nhân hai ma trận 4x4 kiểu cột (như three.js). */
const mul = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + (a[k * 4 + (i % 4)] ?? 0) * (b[Math.floor(i / 4) * 4 + k] ?? 0), 0));

export function LabelOutline({ getViewer, getMeshes }: { getViewer: () => Viewer | null; getMeshes: () => Obj[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cache = new Map<Obj, Topo | null>();
    let raf = 0;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      const v = getViewer();
      if (!v) return;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.lineCap = "butt";
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = still ? 0 : -(time / 40) % 12;
      const cam = v.camera as unknown as { projectionMatrix: { elements: number[] }; matrixWorldInverse: { elements: number[] } };
      const viewProj = mul(cam.projectionMatrix.elements, cam.matrixWorldInverse.elements);
      for (const mesh of getMeshes()) {
        if (!cache.has(mesh)) cache.set(mesh, topology(mesh));
        const topo = cache.get(mesh);
        if (!topo || !mesh.matrixWorld) continue;
        for (const path of outlinePaths(topo, mul(viewProj, mesh.matrixWorld.elements), w, h)) {
          ctx.beginPath();
          ctx.moveTo(path[0] ?? 0, path[1] ?? 0);
          for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i] ?? 0, path[i + 1] ?? 0);
          ctx.stroke();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [getViewer, getMeshes]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
