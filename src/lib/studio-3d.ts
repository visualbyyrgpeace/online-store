/**
 * 3D Studio: lớp mỏng bao quanh viewer.js (public/3d-studio/viewer.js).
 * viewer.js đã gom sẵn Three.js nhưng không xuất THREE ra ngoài, nên ở đây chỉ dùng các
 * phương thức có sẵn trên đối tượng viewer trả về. Không import thêm bản Three nào khác.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const VIEWER_SRC = `${BASE}/3d-studio/viewer.js?v=4`;

export const MAX_TEXTURE_PX = 2048;

/** Ảnh nhãn tải lên được giữ ở độ phân giải gốc, chỉ giới hạn để canvas không vượt sức trình duyệt. */
export const SOURCE_MAX_PX = 8192; // cạnh dài tối đa
const SOURCE_MAX_AREA = 64_000_000; // tổng số điểm ảnh tối đa (~8000x8000)

/** Cạnh dài tối đa (px) của khung vẽ khi siêu lấy mẫu lúc xuất ảnh. */
const SUPERSAMPLE_MAX_PX = 4096;

/* ---------- kiểu tối thiểu của các đối tượng Three mà viewer trả về ---------- */

type Vec = { x: number; y: number; z: number; set(x: number, y: number, z: number): unknown };
export type Col = { r: number; g: number; b: number; set(v: string | number): Col; clone(): Col; getHexString(): string };
export type Tex = {
  isTexture?: boolean;
  image: unknown;
  source: { constructor: new (data: unknown) => unknown };
  flipY: boolean;
  colorSpace: string;
  anisotropy: number;
  wrapS: number;
  wrapT: number;
  rotation: number;
  needsUpdate: boolean;
  repeat: { x: number; y: number; set(x: number, y: number): unknown };
  offset: { x: number; y: number; set(x: number, y: number): unknown };
  center: { x: number; y: number; set(x: number, y: number): unknown };
  clone(): Tex;
  dispose(): void;
};
export type Mat = {
  name: string;
  userData: Record<string, unknown>;
  color?: Col;
  attenuationColor?: Col;
  attenuationDistance?: number;
  emissive?: Col;
  emissiveIntensity?: number;
  map?: Tex | null;
  needsUpdate: boolean;
  dispose(): void;
};
type Mtx = { elements: ArrayLike<number> };
type M16 = [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
type V3 = [number, number, number];
export type Obj = {
  isMesh?: boolean;
  name: string;
  visible?: boolean;
  children?: Obj[];
  parent?: Obj | null;
  material?: Mat | Mat[];
  geometry?: {
    dispose(): void;
    attributes?: {
      position?: { array: ArrayLike<number>; itemSize: number; count: number };
      normal?: { array: ArrayLike<number>; itemSize: number; count: number; needsUpdate: boolean; isInterleavedBufferAttribute?: boolean };
      uv?: { count: number; itemSize: number; getX(i: number): number; getY(i: number): number };
    };
    index?: { array: ArrayLike<number>; count: number } | null;
  };
  matrixWorld?: Mtx;
  traverse(cb: (o: Obj) => void): void;
};
export type Viewer = {
  renderer: {
    domElement: HTMLCanvasElement;
    toneMappingExposure: number;
    /** Tỉ lệ kích thước ảnh khúc xạ (kính/nước) so với khung vẽ. Có từ three.js r17x. */
    transmissionResolutionScale?: number;
    capabilities: { maxTextureSize: number; getMaxAnisotropy(): number };
    getContext(): WebGL2RenderingContext | WebGLRenderingContext;
    getPixelRatio(): number;
    setPixelRatio(v: number): void;
    setSize(w: number, h: number, updateStyle?: boolean): void;
    setClearColor(c: Col | number, alpha?: number): void;
    render(scene: Viewer["scene"], camera: Viewer["camera"]): void;
  };
  scene: { background: Col | null; environment?: { constructor: new (img: unknown) => Tex } | null };
  camera: {
    position: Vec;
    matrixWorld: Mtx;
    projectionMatrixInverse: Mtx;
    aspect: number;
    /** Góc nhìn dọc (độ) của camera phối cảnh. */
    fov?: number;
    updateProjectionMatrix(): void;
    setViewOffset?(fullW: number, fullH: number, x: number, y: number, w: number, h: number): void;
    clearViewOffset?(): void;
  };
  controls: { autoRotate: boolean; target: Vec; update(): void };
  root: Obj;
  /** Sàn lưới (có từ bản viewer.js mới). Ẩn khi xuất ảnh. */
  grid?: { visible: boolean; material: { side?: number; uniforms: Record<string, { value: { set(v: string | number): unknown } }> } };
  /** "high" = siêu lấy mẫu (mặc định), "light" = nhẹ cho máy yếu. Có từ bản viewer.js mới. */
  setQuality?(q: "high" | "light"): void;
  dispose(): void;
};
type MountFn = (
  el: HTMLElement,
  opts: { glb: string; config: Record<string, unknown>; hdri?: string; hdriType?: string },
) => Promise<Viewer>;

declare global {
  interface Window {
    MaterialViewer?: { mount: MountFn; Texture?: new (img: unknown) => Tex };
  }
}

/* ---------- nạp viewer.js (một lần) ---------- */

let viewerScript: Promise<MountFn> | null = null;

export function loadViewer(): Promise<MountFn> {
  if (window.MaterialViewer) return Promise.resolve(window.MaterialViewer.mount);
  if (!viewerScript) {
    viewerScript = new Promise<MountFn>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = VIEWER_SRC;
      s.async = true;
      s.onload = () =>
        window.MaterialViewer ? resolve(window.MaterialViewer.mount) : reject(new Error("viewer_missing"));
      s.onerror = () => reject(new Error("viewer_load_failed"));
      document.head.appendChild(s);
    }).catch((e) => {
      viewerScript = null; // cho phép thử lại
      throw e;
    });
  }
  return viewerScript;
}

/* ---------- tải trước & dùng lại dữ liệu ---------- */

/*
 * viewer.js tự tải HDRI xong mới tải model (nối đuôi nhau). Ở đây ta tải sẵn cả hai song song, giữ trong bộ nhớ
 * rồi đưa blob: URL cho viewer, nên viewer đọc ngay, không tải lại; đổi chai hoặc đổi HDRI cũng không tải lần hai.
 */
const blobCache = new Map<string, Promise<string>>();
const jsonCache = new Map<string, Promise<Record<string, unknown>>>();

/** Phần đã tải (0..1) của từng tệp, và những nơi đang theo dõi (kể cả khi tệp đã được tải trước đó). */
const fileProgress = new Map<string, number>();
const fileListeners = new Map<string, Set<(f: number) => void>>();

function reportProgress(url: string, f: number) {
  fileProgress.set(url, f);
  fileListeners.get(url)?.forEach((cb) => cb(f));
}

/** Đọc từng phần của phản hồi để biết đã tải được bao nhiêu. */
async function readBlob(r: Response, url: string): Promise<Blob> {
  const length = Number(r.headers.get("content-length")) || 0;
  if (!r.body || !length) return r.blob();
  // Máy chủ nén (gzip/br) thì content-length là dung lượng đã nén, còn dữ liệu đọc ra đã giải nén: ước lượng rộng hơn.
  const expected = r.headers.get("content-encoding") ? length * 1.5 : length;
  const reader = r.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    reportProgress(url, Math.min(0.99, loaded / expected));
  }
  return new Blob(chunks, { type: r.headers.get("content-type") ?? "" });
}

/** Tải tệp một lần, trả về blob: URL. blob:/data: URL đưa vào sẽ được giữ nguyên. Lỗi thì không nhớ, lần sau thử lại. */
export function fetchAsBlobUrl(url: string, onProgress?: (fraction: number) => void): Promise<string> {
  if (/^(blob|data):/.test(url)) {
    onProgress?.(1);
    return Promise.resolve(url);
  }
  if (onProgress) {
    let set = fileListeners.get(url);
    if (!set) fileListeners.set(url, (set = new Set()));
    set.add(onProgress);
    onProgress(fileProgress.get(url) ?? 0);
  }
  let p = blobCache.get(url);
  if (!p) {
    const q: Promise<string> = fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await readBlob(r, url);
      reportProgress(url, 1);
      return URL.createObjectURL(blob);
    });
    p = q;
    blobCache.set(url, q);
    q.catch(() => {
      if (blobCache.get(url) === q) blobCache.delete(url);
      fileProgress.delete(url);
    });
  }
  return onProgress ? p.finally(() => fileListeners.get(url)?.delete(onProgress)) : p;
}

/** Đọc config.json một lần (trả về bản sao để nơi dùng có sửa cũng không ảnh hưởng lần sau). */
export function fetchConfigOnce(url: string): Promise<Record<string, unknown>> {
  if (/^(blob|data):/.test(url)) return fetch(url).then((r) => r.json() as Promise<Record<string, unknown>>);
  let p = jsonCache.get(url);
  if (!p) {
    const q: Promise<Record<string, unknown>> = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<Record<string, unknown>>;
    });
    p = q;
    jsonCache.set(url, q);
    q.catch(() => {
      if (jsonCache.get(url) === q) jsonCache.delete(url);
    });
  }
  return p.then((c) => structuredClone(c));
}

/** Tải trước mẫu chai (glb + config) khi người dùng rê chuột vào, để bấm là hiện ngay. */
export function prefetchModelAssets(m: { glb: string; config: string }) {
  void fetchAsBlobUrl(m.glb).catch(() => {});
  void fetchConfigOnce(m.config).catch(() => {});
}

/** Máy yếu (ít nhân CPU / ít RAM / màn cảm ứng): mặc định dùng chế độ nhẹ cho mượt. */
export function isWeakDevice(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number };
  const cores = n.hardwareConcurrency ?? 8;
  const mem = n.deviceMemory ?? 8;
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return cores <= 4 || mem <= 4 || touch;
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function friendlyLoadError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === "viewer_load_failed" || msg === "viewer_missing")
    return "Không tải được bộ hiển thị 3D. Hãy kiểm tra kết nối mạng rồi thử lại.";
  if (/WebAssembly|Content Security Policy/i.test(msg))
    return "Trình duyệt đang chặn bộ giải nén mô hình 3D. Hãy tải lại trang; nếu vẫn lỗi, hãy báo cho quản trị viên.";
  return "Không tải được mẫu chai này. Hãy kiểm tra kết nối mạng rồi thử lại.";
}

/* ---------- danh sách bộ phận (vật liệu) ---------- */

export type PartKind = "water" | "plastic" | "glass" | "other";
export type PartInfo = { id: number; name: string; kind: PartKind; color: string; hasImage: boolean };

type Original = {
  color: string | null;
  attenuationColor: string | null;
  attenuationDistance: number | null;
  map: Tex | null;
  replaced: Tex | null; // texture do người dùng tạo (cần dispose)
};

export type PartStore = {
  mats: Mat[];
  originals: Map<Mat, Original>;
  meshes: { chain: string[]; mat: Mat }[]; // chain = [tên mesh, tên nhóm cha, ...]
};

export function collectParts(root: Obj): { store: PartStore; parts: PartInfo[] } {
  const seen = new Map<Mat, string>(); // vật liệu -> tên mesh đầu tiên dùng nó
  const meshes: PartStore["meshes"] = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const chain: string[] = [];
    for (let n: Obj | null | undefined = o; n; n = n.parent) if (n.name) chain.push(n.name);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!seen.has(m)) seen.set(m, o.name);
      meshes.push({ chain, mat: m });
    }
  });
  const store: PartStore = { mats: [], originals: new Map(), meshes };
  const parts: PartInfo[] = [];
  const used = new Map<string, number>();
  for (const [m, meshName] of seen) {
    const rv = m.userData?.rvKind;
    const kind: PartKind = rv === "water" || rv === "plastic" || rv === "glass" ? rv : "other";
    let base = (m.name || meshName || "Bộ phận").trim() || "Bộ phận";
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    if (n > 1) base = `${base} (${n})`;
    store.originals.set(m, {
      color: m.color ? `#${m.color.getHexString()}` : null,
      attenuationColor: m.attenuationColor ? `#${m.attenuationColor.getHexString()}` : null,
      attenuationDistance: typeof m.attenuationDistance === "number" ? m.attenuationDistance : null,
      map: m.map ?? null,
      replaced: null,
    });
    parts.push({
      id: store.mats.length,
      name: base,
      kind,
      color: m.color ? `#${m.color.getHexString()}` : "#ffffff",
      hasImage: !!m.map,
    });
    store.mats.push(m);
  }
  return { store, parts };
}

/* ---------- cây Layer (giống Outliner của Blender) ---------- */

export type OutlineKind = "group" | "mesh" | "material";

export type OutlineNode = {
  /** Khóa duy nhất theo đường đi trong cây (ổn định khi nạp lại cùng một mẫu chai). */
  key: string;
  name: string;
  kind: OutlineKind;
  /** Chỉ số vật liệu (trong PartStore) của nút này và mọi nút con. */
  matIds: number[];
  children: OutlineNode[];
  /** Đối tượng 3D thật, dùng để ẩn / hiện. Nút vật liệu không có. */
  obj?: Obj;
};

const PRETTY: Record<string, string> = {
  chai: "Chai",
  nhan: "Nhãn",
  nap: "Nắp",
  nuoc: "Nước",
  label: "Label",
  cap: "Cap",
  water: "Water",
  glass: "Glass",
  bottle: "Bottle",
};

/** Tên tệp GLB hay viết không dấu (nhan, nap, nuoc): đổi sang tên dễ đọc, không biết thì giữ nguyên. */
export function prettyName(name: string): string {
  const n = name.trim();
  return PRETTY[fold(n)] ?? n;
}

/**
 * Dựng cây Layer từ cấu trúc thật của model: nhóm > mesh > vật liệu.
 * Bỏ các nhánh không có vật liệu, và gộp những lớp vỏ bọc chỉ có một con (vd. Scene) để cây gọn.
 * Trả về danh sách nút gốc (các đối tượng cấp trên cùng của chai).
 */
export function buildOutline(root: Obj, store: PartStore): OutlineNode[] {
  const index = new Map<Mat, number>();
  store.mats.forEach((m, i) => index.set(m, i));
  const uniq = (a: number[]) => [...new Set(a)];

  const walk = (o: Obj, path: string): OutlineNode | null => {
    const kids: OutlineNode[] = [];
    if (o.isMesh && o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m, i) => {
        const id = index.get(m);
        if (id === undefined) return;
        kids.push({ key: `${path}/m${i}`, name: (m.name ?? "").trim() || `Vật liệu ${id + 1}`, kind: "material", matIds: [id], children: [] });
      });
    }
    (o.children ?? []).forEach((c, i) => {
      const n = walk(c, `${path}/${i}`);
      if (n) kids.push(n);
    });
    if (!kids.length) return null;
    return {
      key: path,
      name: (o.name ?? "").trim() || (o.isMesh ? "Mesh" : "Nhóm"),
      kind: o.isMesh ? "mesh" : "group",
      matIds: uniq(kids.flatMap((k) => k.matIds)),
      children: kids,
      obj: o,
    };
  };

  let top = walk(root, "r");
  if (!top) return [];
  while (top.kind === "group" && top.children.length === 1 && top.children[0]?.kind === "group") top = top.children[0];
  return top.kind === "group" ? top.children : [top];
}

/** Ẩn / hiện một đối tượng của cây Layer trong khung 3D. */
export function setNodeVisible(node: OutlineNode, visible: boolean) {
  if (node.obj) node.obj.visible = visible;
}

const fold = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();

/**
 * Tìm các vật liệu của mesh có tên (hoặc nhóm cha có tên) trùng `name`.
 * Nếu không có, đoán theo `fallback` (ví dụ nhãn: label / nhan / sleeve). Trả về chỉ số vật liệu.
 */
export function findPartIds(store: PartStore, name: string, fallback: RegExp): number[] {
  const want = fold(name);
  const pick = (test: (chain: string[]) => boolean) => {
    const ids = new Set<number>();
    for (const e of store.meshes) if (test(e.chain)) ids.add(store.mats.indexOf(e.mat));
    return [...ids].filter((i) => i >= 0);
  };
  const exact = pick((c) => c.some((n) => fold(n) === want));
  return exact.length ? exact : pick((c) => c.some((n) => fallback.test(fold(n))));
}

/* ---------- chỉ chuột vào nhãn: làm sáng xanh + dò tia ---------- */

/** Các mesh đang dùng vật liệu nhãn (để dò chuột). */
export function labelMeshes(root: Obj, store: PartStore, ids: number[]): Obj[] {
  const want = new Set(ids.map((i) => store.mats[i]).filter(Boolean));
  const out: Obj[] = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (ms.some((m) => want.has(m))) out.push(o);
  });
  return out;
}

/** Tia từ con trỏ có cắt mesh nào trong danh sách không (không cần Raycaster của Three). */
export function pointerHitsMeshes(v: Viewer, host: HTMLElement, meshes: Obj[], clientX: number, clientY: number): boolean {
  const r = host.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const nx = ((clientX - r.left) / r.width) * 2 - 1;
  const ny = -((clientY - r.top) / r.height) * 2 + 1;
  const P = v.camera.projectionMatrixInverse.elements as unknown as M16;
  const W = v.camera.matrixWorld.elements as unknown as M16;
  const vw = P[3] * nx + P[7] * ny + P[11] + P[15];
  const vx = (P[0] * nx + P[4] * ny + P[8] + P[12]) / vw;
  const vy = (P[1] * nx + P[5] * ny + P[9] + P[13]) / vw;
  const vz = (P[2] * nx + P[6] * ny + P[10] + P[14]) / vw;
  let dx = W[0] * vx + W[4] * vy + W[8] * vz;
  let dy = W[1] * vx + W[5] * vy + W[9] * vz;
  let dz = W[2] * vx + W[6] * vy + W[10] * vz;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len;
  dy /= len;
  dz /= len;
  const ox = W[12];
  const oy = W[13];
  const oz = W[14];

  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g?.attributes?.position;
    const M = mesh.matrixWorld?.elements as unknown as M16 | undefined;
    if (!g || !pos || !M) continue;
    const a = pos.array;
    const st = pos.itemSize;
    const idx = g.index?.array;
    const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.count / 3);
    const vert = (i: number, out: V3) => {
      const x = a[i * st] ?? 0;
      const y = a[i * st + 1] ?? 0;
      const z = a[i * st + 2] ?? 0;
      out[0] = M[0] * x + M[4] * y + M[8] * z + M[12];
      out[1] = M[1] * x + M[5] * y + M[9] * z + M[13];
      out[2] = M[2] * x + M[6] * y + M[10] * z + M[14];
    };
    const p0: V3 = [0, 0, 0];
    const p1: V3 = [0, 0, 0];
    const p2: V3 = [0, 0, 0];
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? (idx[t * 3] ?? 0) : t * 3;
      const i1 = idx ? (idx[t * 3 + 1] ?? 0) : t * 3 + 1;
      const i2 = idx ? (idx[t * 3 + 2] ?? 0) : t * 3 + 2;
      vert(i0, p0);
      vert(i1, p1);
      vert(i2, p2);
      // Möller–Trumbore, hai mặt
      const e1x = p1[0] - p0[0];
      const e1y = p1[1] - p0[1];
      const e1z = p1[2] - p0[2];
      const e2x = p2[0] - p0[0];
      const e2y = p2[1] - p0[1];
      const e2z = p2[2] - p0[2];
      const hx = dy * e2z - dz * e2y;
      const hy = dz * e2x - dx * e2z;
      const hz = dx * e2y - dy * e2x;
      const det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det;
      const sx = ox - p0[0];
      const sy = oy - p0[1];
      const sz = oz - p0[2];
      const u = (sx * hx + sy * hy + sz * hz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y;
      const qy = sz * e1x - sx * e1z;
      const qz = sx * e1y - sy * e1x;
      const w = (dx * qx + dy * qy + dz * qz) * inv;
      if (w < 0 || u + w > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (tt > 1e-6) return true;
    }
  }
  return false;
}

const hlSaved = new WeakMap<Mat, { emissive: string | null; intensity: number | undefined; color: string | null }>();

/** Bật / tắt màu xanh nổi bật trên các vật liệu nhãn. */
export function setLabelHighlight(store: PartStore, ids: number[], on: boolean) {
  for (const id of ids) {
    const m = store.mats[id];
    if (!m) continue;
    const saved = hlSaved.get(m);
    if (on && !saved) {
      hlSaved.set(m, {
        emissive: m.emissive ? `#${m.emissive.getHexString()}` : null,
        intensity: m.emissiveIntensity,
        color: m.color ? `#${m.color.getHexString()}` : null,
      });
      m.emissive?.set("#2f6bff");
      if (m.emissive) m.emissiveIntensity = 0.55;
      m.color?.set("#bcd0ff");
    } else if (!on && saved) {
      if (saved.emissive) m.emissive?.set(saved.emissive);
      if (saved.intensity !== undefined) m.emissiveIntensity = saved.intensity;
      if (saved.color) m.color?.set(saved.color);
      hlSaved.delete(m);
    }
  }
}

/**
 * Vùng UV mà mesh nhãn thật sự dùng, tính theo % của TOÀN BỘ ảnh texture (x, y, w, h; gốc ở góc trên trái).
 * Mô hình chai thường chỉ dùng một phần tấm texture (chừa lề, bỏ phần nắp...), nên khung UV editor phải khớp
 * vùng này thì ảnh đặt vào mới đúng với hình dạng chai. null = dùng cả tấm (hoặc không đọc được).
 */
export function labelUvRegion(root: Obj, store: PartStore, ids: number[]): { x: number; y: number; w: number; h: number } | null {
  const meshes = labelMeshes(root, store, ids);
  const base = ids.map((i) => store.mats[i]).map((m) => (m ? store.originals.get(m)?.map : null)).find(Boolean) ?? null;
  const rx = base?.repeat.x || 1;
  const ry = base?.repeat.y || 1;
  const ox = base?.offset.x ?? 0;
  const oy = base?.offset.y ?? 0;
  const flipY = base ? base.flipY : false;
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const o of meshes) {
    const uv = o.geometry?.attributes?.uv;
    if (!uv || uv.itemSize < 2) continue;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * rx + ox;
      const v = uv.getY(i) * ry + oy;
      if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
    }
  }
  if (!Number.isFinite(u0) || !Number.isFinite(v0)) return null;
  const eps = 0.002;
  if (u0 < -eps || v0 < -eps || u1 > 1 + eps || v1 > 1 + eps) return null; // UV lặp / vượt [0,1]: không đoán vùng
  u0 = Math.max(0, u0);
  v0 = Math.max(0, v0);
  u1 = Math.min(1, u1);
  v1 = Math.min(1, v1);
  const w = (u1 - u0) * 100;
  const h = (v1 - v0) * 100;
  if (w < 5 || h < 5) return null;
  if (w > 98 && h > 98) return null;
  // flipY = false (glTF): v = 0 là hàng trên của ảnh. flipY = true: ngược lại.
  const top = flipY ? 1 - v1 : v0;
  return { x: u0 * 100, y: top * 100, w, h };
}

/** Tỉ lệ rộng / cao của ảnh nhãn gốc (nếu đọc được). */
export function labelAspect(store: PartStore, ids: number[]): number | null {
  for (const id of ids) {
    const m = store.mats[id];
    const img = (m ? store.originals.get(m)?.map?.image : null) as { width?: number; height?: number } | null | undefined;
    if (img?.width && img?.height) return img.width / img.height;
  }
  return null;
}

/* ---------- màu ---------- */

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

/** k ∈ [-1, 1]: dương = đậm hơn (tăng bão hòa, giảm sáng nhẹ), âm = nhạt hơn. */
export function deepenColor(hex: string, k: number): string {
  const [r, g, b] = parseHex(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const [nr, ng, nb] = hslToRgb(h, clamp01(s * (1 + 0.3 * k)), clamp01(l * (1 - 0.15 * k)));
  return toHex(nr, ng, nb);
}

const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function setPartColor(store: PartStore, id: number, hex: string) {
  const m = store.mats[id];
  m?.color?.set(hex);
}

/** Độ đậm 0..1 (0,5 = nguyên bản) -> hệ số nhân khoảng cách hấp thụ 2,5 .. 0,4 (đậm hơn = ngắn hơn). */
export const densityFactor = (t: number) => Math.exp(Math.log(2.5) + (Math.log(0.4) - Math.log(2.5)) * clamp01(t));

/**
 * Đổi màu nước thật (không loang): chỉ đổi attenuationColor, color (phủ lớp mặt theo tint),
 * và attenuationDistance. Không đụng tới thickness / ior, không đặt needsUpdate.
 */
export type WaterParams = { tint: number; turbidity: number };

export function applyWater(store: PartStore, hex: string, density: number, params: WaterParams) {
  const k = (clamp01(density) - 0.5) * 2;
  const factor = densityFactor(density);
  const target = parseHex(hex);
  for (const m of store.mats) {
    if (m.userData?.rvKind !== "water") continue;
    const orig = store.originals.get(m);
    m.attenuationColor?.set(deepenColor(hex, k));
    if (m.color) {
      const tint = clamp01(params.tint);
      const turbidity = clamp01(params.turbidity);
      let c = mix([255, 255, 255], target, tint);
      if (turbidity > 0) c = mix(c, [target[0] * 0.35, target[1] * 0.35, target[2] * 0.35], turbidity * 0.5);
      m.color.set(toHex(c[0], c[1], c[2]));
    }
    const base = orig?.attenuationDistance;
    if (typeof base === "number" && Number.isFinite(base)) m.attenuationDistance = base * factor;
  }
}

export function resetWater(store: PartStore) {
  for (const m of store.mats) {
    if (m.userData?.rvKind !== "water") continue;
    const o = store.originals.get(m);
    if (!o) continue;
    if (o.attenuationColor) m.attenuationColor?.set(o.attenuationColor);
    if (o.color) m.color?.set(o.color);
    if (o.attenuationDistance !== null) m.attenuationDistance = o.attenuationDistance;
  }
}

/* ---------- ảnh nhãn ---------- */

export type ImageAdjust = { zoom: number; shiftX: number; shiftY: number; rotate: number; flip: boolean };
export const DEFAULT_ADJUST: ImageAdjust = { zoom: 1, shiftX: 0, shiftY: 0, rotate: 0, flip: false };

/**
 * Đọc ảnh và GIỮ độ phân giải gốc (chỉ thu nhỏ khi vượt SOURCE_MAX_PX / SOURCE_MAX_AREA để trình duyệt
 * không hết bộ nhớ). Ảnh nhỏ hơn giới hạn được giữ nguyên từng điểm ảnh, không vẽ lại qua bước làm mờ.
 * Trả về canvas.
 */
export async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Không đọc được ảnh này. Hãy thử ảnh PNG hoặc JPG khác.");
  }
  try {
    let scale = Math.min(1, SOURCE_MAX_PX / Math.max(bitmap.width, bitmap.height), Math.sqrt(SOURCE_MAX_AREA / (bitmap.width * bitmap.height)));
    for (let attempt = 0; attempt < 4; attempt++) {
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bitmap, 0, 0, w, h);
        return canvas;
      }
      scale *= 0.7; // thiết bị không cấp đủ bộ nhớ canvas → thử nhỏ hơn
    }
    throw new Error("Trình duyệt không xử lý được ảnh.");
  } finally {
    bitmap.close();
  }
}

/**
 * Thay ảnh lên một bộ phận. Nếu đã có map gốc: clone để giữ nguyên UV/transform/flipY/colorSpace/kênh UV,
 * nhưng tạo Source mới (clone dùng chung Source với bản gốc, đặt .image sẽ ghi đè luôn ảnh gốc).
 * Nếu chưa có map: tạo Texture mới từ lớp Texture mà viewer.js xuất ra (MaterialViewer.Texture).
 */
export function replaceImage(v: Viewer, store: PartStore, id: number, canvas: HTMLCanvasElement): boolean {
  const m = store.mats[id];
  const orig = m ? store.originals.get(m) : undefined;
  if (!m || !orig) return false;

  let tex: Tex;
  if (orig.map) {
    tex = orig.map.clone();
    const Source = orig.map.source.constructor;
    tex.source = new Source(canvas) as Tex["source"];
    tex.flipY = orig.map.flipY;
  } else {
    const TexClass = window.MaterialViewer?.Texture ?? v.scene.environment?.constructor;
    if (!TexClass) return false;
    tex = new TexClass(canvas);
    tex.flipY = false;
    tex.wrapS = 1001; // CanvasTexture mặc định cho UV glTF
    tex.wrapT = 1001;
  }
  tex.colorSpace = "srgb";
  tex.anisotropy = v.renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;

  const hadMap = !!m.map;
  if (orig.replaced) orig.replaced.dispose();
  orig.replaced = tex;
  m.map = tex;
  if (!hadMap || !orig.map) {
    m.color?.set("#ffffff"); // tránh ảnh bị nhuốm màu
    m.needsUpdate = true; // bắt buộc: vật liệu vừa có map lần đầu
  }
  return true;
}

export function adjustImage(store: PartStore, id: number, a: ImageAdjust) {
  const m = store.mats[id];
  const orig = m ? store.originals.get(m) : undefined;
  const tex = orig?.replaced;
  if (!m || !orig || !tex) return;
  const base = orig.map; // map gốc (nếu có) quyết định phép biến đổi gốc
  const r0x = base ? base.repeat.x : 1;
  const r0y = base ? base.repeat.y : 1;
  const o0x = base ? base.offset.x : 0;
  const o0y = base ? base.offset.y : 0;
  const rot0 = base ? base.rotation : 0;
  const z = Math.max(0.05, a.zoom);
  const dx = a.shiftX; // đơn vị: phần của ảnh (−0,5 .. 0,5)
  const dy = a.shiftY;
  tex.center.set(0.5, 0.5);
  tex.repeat.set((r0x / z) * (a.flip ? -1 : 1), r0y / z);
  tex.offset.set(o0x + r0x * (0.5 + dx) - 0.5, o0y + r0y * (0.5 + dy) - 0.5);
  tex.rotation = rot0 + (a.rotate * Math.PI) / 180;
}

export function restoreImage(store: PartStore, id: number) {
  const m = store.mats[id];
  const orig = m ? store.originals.get(m) : undefined;
  if (!m || !orig) return;
  if (orig.replaced) {
    orig.replaced.dispose();
    orig.replaced = null;
  }
  if (orig.map) m.map = orig.map;
  else {
    m.map = null;
    if (orig.color) m.color?.set(orig.color);
    m.needsUpdate = true;
  }
}

export function resetAllParts(store: PartStore) {
  resetWater(store);
  store.mats.forEach((m, id) => {
    const o = store.originals.get(m);
    if (!o) return;
    if (m.userData?.rvKind !== "water" && o.color) m.color?.set(o.color);
    restoreImage(store, id);
  });
}

/* ---------- góc nhìn ---------- */

export type ViewName = "front" | "angle" | "back" | "top";
const VIEW_DIR: Record<ViewName, [number, number, number]> = {
  front: [0, 0.12, 1],
  angle: [0.7, 0.35, 0.7],
  back: [0, 0.12, -1],
  top: [0, 1, 0.001],
};

export type CameraPose = { pos: [number, number, number]; target: [number, number, number]; fov?: number };

export function readPose(v: Viewer): CameraPose {
  const p = v.camera.position;
  const t = v.controls.target;
  return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: v.camera.fov };
}

export function viewPose(v: Viewer, name: ViewName): CameraPose {
  const t = v.controls.target;
  const p = v.camera.position;
  const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) || 1;
  const [x, y, z] = VIEW_DIR[name];
  const len = Math.hypot(x, y, z);
  return { pos: [t.x + (x / len) * d, t.y + (y / len) * d, t.z + (z / len) * d], target: [t.x, t.y, t.z] };
}

/** Chuyển camera mượt tới pose mới; trả về hàm hủy. */
export function flyTo(v: Viewer, to: CameraPose, ms = 450): () => void {
  const from = readPose(v);
  const start = performance.now();
  let raf = 0;
  const step = (now: number) => {
    const k = clamp01((now - start) / ms);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const l = (a: number, b: number) => a + (b - a) * e;
    v.camera.position.set(l(from.pos[0], to.pos[0]), l(from.pos[1], to.pos[1]), l(from.pos[2], to.pos[2]));
    v.controls.target.set(l(from.target[0], to.target[0]), l(from.target[1], to.target[1]), l(from.target[2], to.target[2]));
    if (typeof from.fov === "number" && typeof to.fov === "number" && from.fov !== to.fov) {
      v.camera.fov = l(from.fov, to.fov);
      v.camera.updateProjectionMatrix();
    }
    v.controls.update();
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/* ---------- xuất ảnh ---------- */

export const EXPORT_SIZES = [1080, 2048, 4096] as const;

/** Số lần render cộng dồn khi xuất ảnh: 1 = như cũ, nhiều hơn = cạnh mịn hơn, vệt sáng mềm hơn. */
export const EXPORT_SAMPLES = [
  { n: 1, label: "Chuẩn" },
  { n: 8, label: "Cao" },
  { n: 16, label: "Siêu cao" },
] as const;

/** Dãy Halton: rải điểm lệch camera đều đặn trong một pixel. */
function halton(i: number, base: number): number {
  let f = 1;
  let r = 0;
  let n = i + 1;
  while (n > 0) {
    f /= base;
    r += f * (n % base);
    n = Math.floor(n / base);
  }
  return r;
}

export function maxRenderSize(v: Viewer): number {
  const gl = v.renderer.getContext();
  const rb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
  return Math.min(v.renderer.capabilities.maxTextureSize, rb, vp[0] ?? Infinity, vp[1] ?? Infinity);
}

/* ---------- nền trong suốt: chỉ cắt bỏ phần nền bên ngoài hình dáng chai ---------- */

/**
 * Ghép ảnh render trên nền `bg` (color) với mặt nạ hình dáng chai (mask, trắng = có chai, đen = nền).
 * Ngoài chai: trong suốt hoàn toàn. Trong chai: giữ đúng như render trên nền `bg`, kể cả chỗ nhìn xuyên qua
 * kính và nước (không làm mờ xuyên thấu). Riêng viền răng cưa được tách khỏi nền `bg` để không bị viền màu nền.
 * Kết quả ghi vào o (RGBA, alpha thẳng, không nhân trước).
 */
export function cutoutRows(
  color: Uint8ClampedArray,
  mask: Uint8ClampedArray,
  o: Uint8ClampedArray,
  /** Màu nền (sRGB 0..255) mà ảnh `color` đã được render trên đó. Mặc định trắng. */
  bg: readonly [number, number, number] = [255, 255, 255],
) {
  for (let i = 0; i + 3 < color.length; i += 4) {
    const m = mask[i] ?? 0;
    if (m < 1) {
      o[i] = 0;
      o[i + 1] = 0;
      o[i + 2] = 0;
      o[i + 3] = 0;
      continue;
    }
    if (m >= 254) {
      o[i] = color[i] ?? 0;
      o[i + 1] = color[i + 1] ?? 0;
      o[i + 2] = color[i + 2] ?? 0;
      o[i + 3] = 255;
      continue;
    }
    const c = m / 255;
    for (let j = 0; j < 3; j++) {
      const k = (bg[j] ?? 255) * (1 - c); // phần nền lẫn vào điểm ảnh viền
      const v = ((color[i + j] ?? 0) - k) / c;
      o[i + j] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
    o[i + 3] = m;
  }
}

function cutoutCanvas(color: HTMLCanvasElement, mask: HTMLCanvasElement, W: number, H: number, bg: readonly [number, number, number]): HTMLCanvasElement {
  const cctx = color.getContext("2d");
  const mctx = mask.getContext("2d");
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d");
  if (!cctx || !mctx || !octx) throw new Error("Không tạo được ảnh nền trong suốt.");
  const STRIP = 256; // xử lý từng dải để không tốn bộ nhớ ở cỡ 4096
  for (let y = 0; y < H; y += STRIP) {
    const h = Math.min(STRIP, H - y);
    const c = cctx.getImageData(0, y, W, h);
    const m = mctx.getImageData(0, y, W, h);
    const o = octx.createImageData(W, h);
    cutoutRows(c.data, m.data, o.data, bg);
    octx.putImageData(o, 0, y);
  }
  return out;
}

type MaskMaterial = {
  color: { setRGB(r: number, g: number, b: number): unknown };
  emissive: { setRGB(r: number, g: number, b: number): unknown };
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  side: number;
  toneMapped: boolean;
  dispose(): void;
};

/** Vật liệu phát sáng trắng thuần, không đổ bóng, không tone mapping: chai hiện thành hình trắng trên nền đen. */
function createMaskMaterial(v: Viewer): MaskMaterial | null {
  const found: { ctor: (new () => MaskMaterial) | null } = { ctor: null };
  v.root.traverse((o) => {
    if (found.ctor || !o.isMesh || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m) found.ctor = m.constructor as unknown as new () => MaskMaterial;
  });
  if (!found.ctor) return null;
  const mat = new found.ctor();
  mat.color.setRGB(0, 0, 0);
  mat.emissive.setRGB(1, 1, 1);
  mat.emissiveIntensity = 1;
  mat.roughness = 1;
  mat.metalness = 0;
  mat.side = 2; // DoubleSide
  mat.toneMapped = false;
  return mat;
}

/**
 * Renderer không bật preserveDrawingBuffer, nên render và toBlob phải nằm trong cùng một tác vụ.
 * toBlob chụp bitmap ngay lúc gọi, nên có thể khôi phục kích thước ngay sau đó.
 */
export async function renderToBlob(
  v: Viewer,
  host: HTMLElement,
  longEdge: number,
  transparent: boolean,
  bgColor: Col,
  bgVisible: boolean,
  samples = 1,
  /** Cạnh (px màn hình) của khung vuông ở giữa khung nhìn. Có giá trị thì chỉ xuất đúng vùng trong khung, ảnh vuông. */
  frameSide?: number,
): Promise<Blob> {
  const cw = Math.max(10, host.clientWidth);
  const ch = Math.max(10, host.clientHeight);
  const aspect = cw / ch;
  const square = typeof frameSide === "number" && frameSide > 0;
  const W = square ? longEdge : aspect >= 1 ? longEdge : Math.round(longEdge * aspect);
  const H = square ? longEdge : aspect >= 1 ? Math.round(longEdge / aspect) : longEdge;
  const max = maxRenderSize(v);
  if (W > max || H > max) {
    throw new Error(`Thiết bị này chỉ xuất được tối đa ${max}px. Hãy chọn kích thước nhỏ hơn.`);
  }

  // Siêu lấy mẫu 2x rồi thu nhỏ: cạnh kính, vệt sáng và chữ trên nhãn mịn hơn hẳn MSAA đơn thuần.
  // Chỉ bật khi thiết bị đủ sức (cạnh dài x2 không vượt SUPERSAMPLE_MAX_PX).
  const ss = longEdge * 2 <= Math.min(max, SUPERSAMPLE_MAX_PX) ? 2 : 1;
  const RW = W * ss;
  const RH = H * ss;

  const { renderer, scene, camera } = v;
  const prevRatio = renderer.getPixelRatio();
  const prevBg = scene.background;
  const prevTScale = renderer.transmissionResolutionScale;
  let pending: Promise<Blob | null>;
  let prevRotate: boolean | null = null;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(RW, RH, false);
    // Khung vuông: giữ tỉ lệ của khung nhìn, rồi dùng view offset cắt đúng ô vuông ở giữa.
    camera.aspect = square ? cw / ch : W / H;
    camera.updateProjectionMatrix();
    const scale = square ? RW / (frameSide as number) : 1;
    const fullW = square ? cw * scale : RW;
    const fullH = square ? ch * scale : RH;

    // Độ mờ của kính/nhựa nhám/nước do three.js tính theo kích thước ảnh khúc xạ (lod = log2(rộng) × độ nhám).
    // Để mặc định (bằng cả ảnh xuất, tới 4096²) thì độ mờ khác khung nhìn 3D, lại rất nặng bộ nhớ GPU
    // (half-float + khử răng cưa 4x) và trên máy yếu kính có thể hỏng. Giữ ảnh khúc xạ cùng mật độ điểm ảnh
    // với khung nhìn đang xem (không nhỏ hơn) thì hiệu ứng khớp với khung nhìn, nhẹ hơn mà vẫn mượt (lọc bicubic).
    if (typeof prevTScale === "number") {
      const outPerCss = square ? RW / (frameSide as number) : RW / cw; // điểm ảnh xuất ra trên mỗi px màn hình
      renderer.transmissionResolutionScale = Math.min(prevTScale, Math.max(0.1, prevRatio / outPerCss));
    }
    const baseX = square ? (fullW - RW) / 2 : 0;
    const baseY = square ? (fullH - RH) / 2 : 0;

    // Nền trong suốt: chỉ cắt bỏ phần nền bên ngoài hình dáng chai. Bên trong chai (kể cả chỗ nhìn xuyên qua
    // kính và nước) phải giống hệt khung nhìn 3D, nên ảnh màu được render trên ĐÚNG màu nền đang hiển thị
    // (kính/nước khúc xạ nền, nên render trên nền trắng sẽ làm màu vật liệu lệch khi nền không phải màu trắng).
    // Khi khung nhìn không có màu nền (nền trong suốt) thì dùng nền trắng đặc để ba.js không ép lớp nhìn xuyên
    // lấy nền trắng nửa trong làm chai bị trắng đục.
    const matting = transparent || !bgVisible;
    // Cộng dồn nhiều lần render với camera lệch dưới 1 pixel rồi lấy trung bình (khử răng cưa, làm mềm vệt sáng).
    // Ở cỡ 4096 chỉ cộng dồn tối đa 8 lần.
    const m = Math.max(1, Math.min(samples, longEdge >= 4096 ? 8 : 16));

    const pass = (): HTMLCanvasElement => {
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      const octx = out.getContext("2d");
      if (!octx) throw new Error("Không tạo được ảnh. Hãy thử kích thước nhỏ hơn.");
      let src: HTMLCanvasElement = renderer.domElement;
      let accumulated = false;
      if (m > 1 && typeof camera.setViewOffset === "function") {
        const acc = document.createElement("canvas");
        acc.width = RW;
        acc.height = RH;
        const actx = acc.getContext("2d");
        if (actx) {
          if (prevRotate === null) {
            prevRotate = v.controls.autoRotate;
            v.controls.autoRotate = false;
          }
          for (let i = 0; i < m; i++) {
            camera.setViewOffset(fullW, fullH, baseX + halton(i, 2) - 0.5, baseY + halton(i, 3) - 0.5, RW, RH);
            renderer.render(scene, camera);
            // Không có preserveDrawingBuffer: phải chép khung vẽ ngay sau render, trong cùng tác vụ.
            actx.globalAlpha = 1 / (i + 1);
            actx.drawImage(renderer.domElement, 0, 0);
          }
          actx.globalAlpha = 1;
          src = acc;
          accumulated = true;
        }
      }
      if (!accumulated) {
        if (square && typeof camera.setViewOffset === "function") camera.setViewOffset(fullW, fullH, baseX, baseY, RW, RH);
        renderer.render(scene, camera);
      }
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high"; // thu nhỏ từ siêu lấy mẫu 2x (nếu có)
      octx.drawImage(src, 0, 0, W, H);
      return out;
    };

    let result: HTMLCanvasElement;
    if (matting) {
      // Mặt phẳng đổ bóng dưới chai tự ẩn khi nền không có màu (xem onBeforeRender của scene trong viewer.js).
      let bgRGB: [number, number, number] = [255, 255, 255];
      if (bgVisible) {
        scene.background = bgColor; // đúng như khung nhìn đang hiển thị
        renderer.setClearColor(bgColor, 1);
        const hex = bgColor.getHexString();
        if (/^[0-9a-fA-F]{6}$/.test(hex)) bgRGB = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
      } else {
        scene.background = null;
        renderer.setClearColor(0xffffff, 1);
      }
      const color = pass();
      // Lượt tạo mặt nạ: không được vẽ nền (nền Color của scene sẽ ghi đè màu xóa đen).
      scene.background = null;
      const mask = createMaskMaterial(v);
      if (!mask) throw new Error("Không tạo được ảnh nền trong suốt.");
      const sc = scene as unknown as { overrideMaterial: unknown; environmentIntensity: number };
      const prevOverride = sc.overrideMaterial;
      const prevEnv = sc.environmentIntensity;
      try {
        sc.overrideMaterial = mask;
        sc.environmentIntensity = 0; // không để phản chiếu môi trường làm lệch mặt nạ
        renderer.setClearColor(0x000000, 1);
        result = cutoutCanvas(color, pass(), W, H, bgRGB);
      } finally {
        sc.overrideMaterial = prevOverride;
        sc.environmentIntensity = prevEnv;
        mask.dispose();
      }
    } else {
      scene.background = prevBg ?? bgColor; // giữ nguyên nền đang hiển thị (kể cả nền HDRI nếu có)
      renderer.setClearColor(bgColor, 1);
      result = pass();
    }
    pending = new Promise<Blob | null>((resolve) => result.toBlob(resolve, "image/png"));
  } finally {
    camera.clearViewOffset?.();
    if (prevRotate !== null) v.controls.autoRotate = prevRotate;
    if (typeof prevTScale === "number") renderer.transmissionResolutionScale = prevTScale;
    renderer.setPixelRatio(prevRatio);
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    scene.background = prevBg;
    if (prevBg) renderer.setClearColor(prevBg, 1);
    else renderer.setClearColor(0, 0);
  }
  const blob = await pending;
  if (!blob) throw new Error("Không tạo được ảnh. Hãy thử kích thước nhỏ hơn.");
  return blob;
}

export function exportFileName(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `san-pham-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
}

/* ---------- dọn dẹp ---------- */

export function disposeModel(v: Viewer, store: PartStore | null) {
  if (store) {
    for (const o of store.originals.values()) o.replaced?.dispose();
  }
  v.root.traverse((o) => {
    o.geometry?.dispose();
    if (!o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const val of Object.values(m)) {
        if (val && typeof val === "object" && (val as Tex).isTexture) (val as Tex).dispose();
      }
      m.dispose();
    }
  });
  v.dispose();
}

/** Phần chiều cao khung xuất mà chai / lon chiếm (giống nhau cho mọi mẫu). */
const FIT_FILL = 0.84;

type FitNode = {
  isMesh?: boolean;
  visible: boolean;
  matrixWorld: { elements: ArrayLike<number> };
  geometry?: { boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null; computeBoundingBox(): void };
  updateWorldMatrix(parents: boolean, children: boolean): void;
  traverseVisible(cb: (o: FitNode) => void): void;
};

/** Đặt camera sao cho mẫu nằm giữa và chiếm FIT_FILL khung vuông (cạnh sidePx) ở giữa khung nhìn. */
export function fitToFrame(v: Viewer, host: HTMLElement, sidePx: number) {
  const root = v.root as unknown as FitNode;
  root.updateWorldMatrix(true, true);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  root.traverseVisible((o) => {
    const g = o.geometry;
    if (!o.isMesh || !g) return;
    g.computeBoundingBox();
    const b = g.boundingBox;
    if (!b) return;
    const m = o.matrixWorld.elements;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? b.max.x : b.min.x;
      const y = i & 2 ? b.max.y : b.min.y;
      const z = i & 4 ? b.max.z : b.min.z;
      for (let a = 0; a < 3; a++) {
        const w = m[a]! * x + m[4 + a]! * y + m[8 + a]! * z + m[12 + a]!;
        lo[a] = Math.min(lo[a]!, w);
        hi[a] = Math.max(hi[a]!, w);
      }
    }
  });
  if (!Number.isFinite(lo[0]!) || sidePx <= 0) return;
  const [cx, cy, cz] = [0, 1, 2].map((a) => (lo[a]! + hi[a]!) / 2) as [number, number, number];
  const depth = Math.max(hi[0]! - lo[0]!, hi[2]! - lo[2]!);
  const size = Math.max(hi[1]! - lo[1]!, depth);
  const fov = 30;
  const visible = (size * host.clientHeight) / (FIT_FILL * sidePx);
  const dist = visible / (2 * Math.tan((fov * Math.PI) / 360)) + depth / 2;
  // mở mẫu nào cũng nhìn thẳng chính diện: không xoay ngang, không chúi xuống
  v.controls.target.set(cx, cy, cz);
  v.camera.position.set(cx, cy, cz + dist);
  v.camera.fov = fov;
  v.camera.updateProjectionMatrix();
  v.controls.update();
}
