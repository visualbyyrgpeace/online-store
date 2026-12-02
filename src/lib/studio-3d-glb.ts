/**
 * 3D Studio, phần dành cho admin: nhập một tệp .glb thô, chỉnh vật liệu rồi xuất "gói chai" (model.glb + config.json + thumb.png)
 * để chép vào public/3d-studio/models/<id>/ của chính web này.
 *
 * Không dùng Three.js ở đây: tệp GLB chỉ là JSON + dữ liệu nhị phân, nên ta mở phần JSON, ghi lại thông số vật liệu
 * đang hiển thị, rồi đóng gói lại. Phần nhị phân (hình khối, ảnh nhúng) được giữ nguyên từng byte.
 */

export type Rgb = [number, number, number];

export type GltfMaterial = {
  name?: string;
  pbrMetallicRoughness?: { baseColorFactor?: number[]; metallicFactor?: number; roughnessFactor?: number; [k: string]: unknown };
  emissiveFactor?: number[];
  alphaMode?: string;
  doubleSided?: boolean;
  extensions?: Record<string, Record<string, unknown>>;
  extras?: Record<string, unknown>;
  [k: string]: unknown;
};

export type GltfJson = {
  materials?: GltfMaterial[];
  buffers?: { uri?: string; byteLength?: number }[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  [k: string]: unknown;
};

export type GlbParts = { json: GltfJson; bin: Uint8Array | null };

export type GlbErrorCode = "not_glb" | "version" | "no_json" | "external" | "no_materials";

export class GlbError extends Error {
  code: GlbErrorCode;
  constructor(code: GlbErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const pad4 = (n: number) => (n + 3) & ~3;

/** Mở tệp .glb thành phần JSON và phần nhị phân. */
export function parseGlb(buf: ArrayBuffer): GlbParts {
  if (buf.byteLength < 20) throw new GlbError("not_glb", "Tệp quá nhỏ, không phải GLB.");
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw new GlbError("not_glb", "Đây không phải tệp .glb (thiếu dấu nhận dạng glTF).");
  if (dv.getUint32(4, true) !== 2) throw new GlbError("version", "Chỉ nhận GLB phiên bản 2.");
  const total = Math.min(dv.getUint32(8, true), buf.byteLength);

  let json: GltfJson | null = null;
  let bin: Uint8Array | null = null;
  let off = 12;
  while (off + 8 <= total) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const start = off + 8;
    const end = start + len;
    if (end > total) throw new GlbError("not_glb", "Tệp GLB bị cắt cụt hoặc hỏng.");
    if (type === CHUNK_JSON && !json) {
      try {
        json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, start, len))) as GltfJson;
      } catch {
        throw new GlbError("no_json", "Không đọc được phần mô tả (JSON) trong GLB.");
      }
    } else if (type === CHUNK_BIN && !bin) {
      bin = new Uint8Array(buf.slice(start, end));
    }
    off = pad4(end);
  }
  if (!json || typeof json !== "object") throw new GlbError("no_json", "GLB không có phần mô tả (JSON).");
  if (json.buffers?.some((b) => typeof b.uri === "string" && !b.uri.startsWith("data:"))) {
    throw new GlbError("external", "GLB này tham chiếu tệp ngoài. Hãy xuất lại thành .glb nhúng đủ dữ liệu.");
  }
  return { json, bin };
}

/** Đóng lại thành tệp .glb. */
export function packGlb(parts: GlbParts): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(parts.json));
  const jsonLen = pad4(jsonBytes.length);
  const bin = parts.bin;
  const binLen = bin ? pad4(bin.length) : 0;
  const total = 12 + 8 + jsonLen + (bin ? 8 + binLen : 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, CHUNK_JSON, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen); // JSON đệm bằng khoảng trắng
  if (bin) {
    const o = 20 + jsonLen;
    dv.setUint32(o, binLen, true);
    dv.setUint32(o + 4, CHUNK_BIN, true);
    out.set(bin, o + 8); // phần đệm còn lại tự là 0
  }
  return out;
}

/**
 * Chuẩn bị tệp vừa nhập: mỗi vật liệu có tên riêng (cấu hình khớp theo tên) và mang số thứ tự rvIndex,
 * để sau này biết vật liệu đang hiển thị ứng với vật liệu nào trong tệp.
 */
export function prepareImport(json: GltfJson): GltfJson {
  const out = structuredClone(json);
  const mats = out.materials;
  if (!mats || mats.length === 0) throw new GlbError("no_materials", "GLB này không có vật liệu nào để chỉnh.");
  const seen = new Set<string>();
  mats.forEach((m, i) => {
    const base = typeof m.name === "string" && m.name.trim() ? m.name.trim() : `Vật liệu ${i + 1}`;
    let name = base;
    for (let k = 2; seen.has(name); k++) name = `${base} ${k}`;
    seen.add(name);
    m.name = name;
    m.extras = { ...(m.extras ?? {}), rvIndex: i };
  });
  return out;
}

const foldName = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

export type MatKind = "none" | "plastic" | "glass" | "water";

/**
 * Đoán loại vật liệu theo tên (tên vật liệu, mesh, nút và các nút cha dùng nó):
 * "nuoc / water / liquid" là nước, "chai / bottle / body / glass / pet..." là nhựa. Nhãn và nắp luôn là vật liệu cơ bản.
 * Chỉ là gợi ý ban đầu, admin đổi lại được.
 */
export function guessKinds(json: GltfJson): Record<number, MatKind> {
  const nodes = (json.nodes ?? []) as { name?: string; mesh?: number; children?: number[] }[];
  const meshes = (json.meshes ?? []) as { name?: string; primitives?: { material?: number }[] }[];
  const parent = new Map<number, number>();
  nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));

  const names = new Map<number, string[]>();
  const add = (mat: number, n: unknown) => {
    if (typeof n !== "string" || !n) return;
    const list = names.get(mat);
    if (list) list.push(n);
    else names.set(mat, [n]);
  };
  nodes.forEach((n, i) => {
    if (typeof n.mesh !== "number") return;
    const mesh = meshes[n.mesh];
    for (const p of mesh?.primitives ?? []) {
      if (typeof p.material !== "number") continue;
      add(p.material, mesh?.name);
      for (let k: number | undefined = i, guard = 0; k !== undefined && guard < 32; k = parent.get(k), guard++) add(p.material, nodes[k]?.name);
    }
  });
  (json.materials ?? []).forEach((m, i) => add(i, m.name));

  const has = (list: string[], keys: string[]) => list.some((n) => keys.some((k) => foldName(n).includes(k)));
  const out: Record<number, MatKind> = {};
  (json.materials ?? []).forEach((_, i) => {
    const list = names.get(i) ?? [];
    if (has(list, ["nhan", "label", "nap", "cap", "lid"])) return;
    if (has(list, ["nuoc", "water", "liquid"])) out[i] = "water";
    else if (has(list, ["chai", "bottle", "body", "than", "glass", "kinh", "pet", "plastic", "nhua"])) out[i] = "plastic";
  });
  return out;
}

/** Đổi loại vật liệu ngay trên JSON (chưa có thông số đang hiển thị): gắn loại và thêm phần mở rộng để thành vật liệu Physical. */
export function convertKinds(json: GltfJson, kinds: Record<number, MatKind>): GltfJson {
  const out = structuredClone(json);
  const used = new Set(out.extensionsUsed ?? []);
  for (const [k, kind] of Object.entries(kinds)) {
    const def = out.materials?.[Number(k)];
    if (!def || kind === "none") continue;
    def.extras = { ...(def.extras ?? {}), rvKind: kind };
    const ext: Record<string, Record<string, unknown>> = { ...(def.extensions ?? {}) };
    ext.KHR_materials_transmission ??= { transmissionFactor: 0 };
    ext.KHR_materials_volume ??= { thicknessFactor: 0 };
    def.extensions = ext;
    used.add("KHR_materials_transmission");
    used.add("KHR_materials_volume");
  }
  if (used.size) out.extensionsUsed = [...used];
  return out;
}

/* ---------- ghi thông số vật liệu đang hiển thị vào JSON ---------- */

export type LivePhysical = {
  transmission: number;
  thickness: number;
  attenuationDistance: number;
  attenuationColor: Rgb;
  ior: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenColor: Rgb;
  sheenRoughness: number;
  specularIntensity: number;
  dispersion: number;
};

/** Ảnh chụp vật liệu Three.js đang hiển thị (màu ở không gian tuyến tính, đúng như glTF cần). */
export type LiveMat = {
  index: number;
  color: Rgb;
  opacity: number;
  roughness: number;
  metalness: number;
  emissive: Rgb;
  emissiveIntensity: number;
  doubleSided: boolean;
  transparent: boolean;
  physical: LivePhysical | null;
  extras: Record<string, number | string>;
};

const r6 = (n: number) => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : 0);
const rgb6 = (c: Rgb): number[] => [r6(c[0]), r6(c[1]), r6(c[2])];
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const RV_KEYS = ["rvKind", "rvChord", "rvBlur", "rvRef"] as const;

export type BakeOptions = {
  /** Giữ rvIndex trong extras (khi còn chỉnh tiếp). Khi xuất gói thì bỏ. */
  keepIndex: boolean;
  /** Đổi loại vật liệu theo số thứ tự rvIndex. */
  kinds?: Record<number, MatKind>;
};

/**
 * Trả về bản JSON mới, trong đó các vật liệu có trong `lives` mang đúng thông số đang thấy trên màn hình.
 * Texture, ảnh và mọi thứ khác của vật liệu được giữ nguyên.
 */
export function bakeMaterials(json: GltfJson, lives: LiveMat[], opts: BakeOptions): GltfJson {
  const out = structuredClone(json);
  const defs = out.materials ?? [];
  const used = new Set(out.extensionsUsed ?? []);

  for (const lv of lives) {
    const def = defs[lv.index];
    if (!def) continue;
    const kindOverride = opts.kinds?.[lv.index];

    // màu, độ nhám, kim loại, độ đục
    const pbr = (def.pbrMetallicRoughness ??= {});
    pbr.baseColorFactor = [...rgb6(lv.color), r6(clamp01(lv.opacity))];
    pbr.roughnessFactor = r6(clamp01(lv.roughness));
    pbr.metallicFactor = r6(clamp01(lv.metalness));
    if (lv.doubleSided) def.doubleSided = true;
    else delete def.doubleSided;
    if (lv.transparent) {
      if (def.alphaMode !== "MASK") def.alphaMode = "BLEND";
    } else if (def.alphaMode === "BLEND") {
      delete def.alphaMode;
    }

    const ext: Record<string, Record<string, unknown>> = { ...(def.extensions ?? {}) };

    // phát sáng
    const em = lv.emissive;
    if (em[0] > 0 || em[1] > 0 || em[2] > 0) {
      def.emissiveFactor = rgb6([clamp01(em[0]), clamp01(em[1]), clamp01(em[2])]);
      if (Math.abs(lv.emissiveIntensity - 1) > 1e-4) {
        ext.KHR_materials_emissive_strength = { emissiveStrength: r6(lv.emissiveIntensity) };
        used.add("KHR_materials_emissive_strength");
      } else delete ext.KHR_materials_emissive_strength;
    } else {
      delete def.emissiveFactor;
      delete ext.KHR_materials_emissive_strength;
    }

    // loại vật liệu (đã chọn lại hoặc đang có) quyết định có ghi đủ bộ thuộc tính Physical hay không
    const kind: MatKind = kindOverride ?? (lv.extras.rvKind === "plastic" || lv.extras.rvKind === "glass" || lv.extras.rvKind === "water" ? (lv.extras.rvKind as MatKind) : "none");
    const tuned = kind !== "none";
    const p = lv.physical;
    const has = (k: string) => ext[k] !== undefined;
    const put = (k: string, values: Record<string, unknown>) => {
      ext[k] = { ...(ext[k] ?? {}), ...values };
      used.add(k);
    };
    if (p || tuned) {
      const q: LivePhysical = p ?? {
        transmission: 0,
        thickness: 0,
        attenuationDistance: Infinity,
        attenuationColor: [1, 1, 1],
        ior: 1.5,
        clearcoat: 0,
        clearcoatRoughness: 0,
        sheen: 0,
        sheenColor: [0, 0, 0],
        sheenRoughness: 0.5,
        specularIntensity: 1,
        dispersion: 0,
      };
      if (tuned || has("KHR_materials_transmission") || q.transmission > 0) put("KHR_materials_transmission", { transmissionFactor: r6(clamp01(q.transmission)) });
      if (tuned || has("KHR_materials_volume") || q.thickness > 0) {
        const vol: Record<string, unknown> = { thicknessFactor: r6(Math.max(0, q.thickness)), attenuationColor: rgb6(q.attenuationColor) };
        if (Number.isFinite(q.attenuationDistance) && q.attenuationDistance > 0) vol.attenuationDistance = r6(q.attenuationDistance);
        else if (ext.KHR_materials_volume) delete ext.KHR_materials_volume.attenuationDistance;
        put("KHR_materials_volume", vol);
      }
      if (has("KHR_materials_ior") || Math.abs(q.ior - 1.5) > 1e-4) put("KHR_materials_ior", { ior: r6(q.ior) });
      if (has("KHR_materials_clearcoat") || q.clearcoat > 0) put("KHR_materials_clearcoat", { clearcoatFactor: r6(clamp01(q.clearcoat)), clearcoatRoughnessFactor: r6(clamp01(q.clearcoatRoughness)) });
      // glTF không có hệ số sheen riêng: độ mạnh nằm trong màu sheen, nên nhân vào màu
      if (has("KHR_materials_sheen") || q.sheen > 0) {
        const k = Math.max(0, q.sheen);
        put("KHR_materials_sheen", { sheenColorFactor: rgb6([q.sheenColor[0] * k, q.sheenColor[1] * k, q.sheenColor[2] * k]), sheenRoughnessFactor: r6(clamp01(q.sheenRoughness)) });
      }
      if (has("KHR_materials_specular") || Math.abs(q.specularIntensity - 1) > 1e-4) put("KHR_materials_specular", { specularFactor: r6(clamp01(q.specularIntensity)) });
      if (has("KHR_materials_dispersion") || q.dispersion > 0) put("KHR_materials_dispersion", { dispersion: r6(Math.max(0, q.dispersion)) });
    }
    if (Object.keys(ext).length) def.extensions = ext;
    else delete def.extensions;

    // extras: loại vật liệu cho Studio + thông số lớp nước
    const extras: Record<string, unknown> = { ...(def.extras ?? {}) };
    for (const k of RV_KEYS) delete extras[k];
    if (kind !== "none") {
      extras.rvKind = kind;
      for (const k of ["rvChord", "rvBlur", "rvRef"] as const) {
        const v = lv.extras[k];
        if (kind === "water" && typeof v === "number") extras[k] = r6(v);
      }
    }
    if (!opts.keepIndex) delete extras.rvIndex;
    if (Object.keys(extras).length) def.extras = extras;
    else delete def.extras;
  }

  if (used.size) out.extensionsUsed = [...used];
  return out;
}

/* ---------- gói zip (không nén) ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = (CRC_TABLE[(c ^ (d[i] as number)) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export type ZipFile = { name: string; data: Uint8Array };

/** Tạo tệp .zip kiểu "store" (không nén; GLB vốn đã gọn). Tên tệp nên là ASCII, dùng "/" để chia thư mục. */
export function makeZip(files: ZipFile[], now = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + name.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true); // tên UTF-8
    l.setUint16(8, 0, true); // không nén
    l.setUint16(10, time, true);
    l.setUint16(12, date, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, f.data.length, true);
    l.setUint32(22, f.data.length, true);
    l.setUint16(26, name.length, true);
    l.setUint16(28, 0, true);
    local.set(name, 30);

    const cen = new Uint8Array(46 + name.length);
    const c = new DataView(cen.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, time, true);
    c.setUint16(14, date, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, f.data.length, true);
    c.setUint32(24, f.data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    cen.set(name, 46);

    parts.push(local, f.data);
    central.push(cen);
    offset += local.length + f.data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true);
  e.setUint32(16, offset, true);

  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const b of all) {
    out.set(b, p);
    p += b.length;
  }
  return out;
}
