/** GIAN HÀNG 3D: khung dựng riêng (three.js) có nắng, đèn, bóng đổ, AO, sàn phản chiếu và thay nhãn. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";

const LABEL_NAME = /label(?:[ _.-]?\d+)*$/i;
const SIZE = 4; // mô hình được đưa về cạnh lớn nhất = 4 đơn vị để ánh sáng luôn đúng cỡ

export type BoothLight = { sun: number; azimuth: number; elevation: number; lamps: number; env: number; exposure: number; reflect: number; ao: boolean; dark: boolean };
export const BOOTH_LIGHT: BoothLight = { sun: 2.2, azimuth: 35, elevation: 50, lamps: 1, env: 0.55, exposure: 1, reflect: 0.18, ao: true, dark: false };

export type Fit = { mode: "cover" | "contain" | "stretch"; zoom: number; x: number; y: number; turn: number; bg: string; useUv: boolean };
export const DEFAULT_FIT: Fit = { mode: "cover", zoom: 1, x: 0, y: 0, turn: 0, bg: "#ffffff", useUv: false };
export type LabelTarget = { key: string; name: string; aspect: number; hasUv: boolean; image: HTMLImageElement | null; fit: Fit };

type Face = { normal: THREE.Vector3; image: HTMLImageElement; fit: Fit; mat: THREE.MeshStandardMaterial };
type LabelMesh = { mesh: THREE.Mesh; name: string; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; faces: Map<string, Face> };

/** Vẽ ảnh vào khung có đúng tỉ lệ của mặt nhãn (dùng cho cả xem trước lẫn texture thật). */
export function drawLabel(c: HTMLCanvasElement, img: HTMLImageElement, aspect: number, fit: Fit, long: number) {
  c.width = Math.max(2, Math.round(aspect >= 1 ? long : long * aspect));
  c.height = Math.max(2, Math.round(aspect >= 1 ? long / aspect : long));
  const g = c.getContext("2d");
  if (!g) return;
  g.fillStyle = fit.bg;
  g.fillRect(0, 0, c.width, c.height);
  const side = fit.turn % 180 !== 0;
  const iw = side ? img.height : img.width;
  const ih = side ? img.width : img.height;
  const k = (fit.mode === "cover" ? Math.max : Math.min)(c.width / iw, c.height / ih);
  const w = (fit.mode === "stretch" ? c.width : iw * k) * fit.zoom;
  const h = (fit.mode === "stretch" ? c.height : ih * k) * fit.zoom;
  g.imageSmoothingQuality = "high";
  g.translate(c.width * (0.5 + fit.x), c.height * (0.5 + fit.y));
  g.rotate((fit.turn * Math.PI) / 180);
  g.drawImage(img, -(side ? h : w) / 2, -(side ? w : h) / 2, side ? h : w, side ? w : h);
}

/** Trục ngang / dọc của một mặt khi nhìn thẳng vào nó. */
function axes(n: THREE.Vector3) {
  const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = up.cross(n).normalize();
  return { right, up: n.clone().cross(right).normalize() };
}

/** Các tam giác của mesh trong toạ độ thế giới, lọc theo mặt có pháp tuyến n, kèm khung bao 2 chiều. */
function measure(mesh: THREE.Mesh, geo: THREE.BufferGeometry, n: THREE.Vector3) {
  const pos = geo.getAttribute("position");
  const count = (geo.index?.count ?? pos.count) / 3;
  const flip = mesh.matrixWorld.determinant() < 0 ? -1 : 1;
  const tri = new THREE.Triangle();
  const tris = Array.from({ length: count }, (_, t) => {
    const ids = [0, 1, 2].map((k) => (geo.index ? geo.index.getX(t * 3 + k) : t * 3 + k));
    const pts = ids.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    const [a, b, c] = pts as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    return { ids, pts, dot: tri.set(a, b, c).getNormal(new THREE.Vector3()).dot(n) * flip };
  });
  // mặt một lớp nhìn từ phía sau: không có tam giác cùng hướng thì lấy hướng ngược lại
  const back = !tris.some((t) => t.dot > 0.9);
  const on = tris.map((t) => (back ? -t.dot : t.dot) > 0.9);
  const { right, up } = axes(n);
  const box = new THREE.Box2();
  tris.forEach((t, i) => on[i] && t.pts.forEach((p) => box.expandByPoint(new THREE.Vector2(p.dot(right), p.dot(up)))));
  const size = box.getSize(new THREE.Vector2());
  return { tris, on, right, up, box, aspect: size.x > 0 && size.y > 0 ? size.x / size.y : 1 };
}

export async function createBooth(host: HTMLElement, url: string, opts: { hdri: string; lite: boolean; onPick: (t: LabelTarget) => void }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lite ? 1 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";

  const draco = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.6/");
  const gltf = await new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  draco.dispose();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  let env: THREE.WebGLRenderTarget;
  try {
    const hdr = await new EXRLoader().loadAsync(opts.hdri);
    env = pmrem.fromEquirectangular(hdr);
    hdr.dispose();
  } catch {
    env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  }
  pmrem.dispose();
  scene.environment = env.texture;

  const model = gltf.scene;
  const raw = new THREE.Box3().setFromObject(model);
  const s = SIZE / (Math.max(...raw.getSize(new THREE.Vector3()).toArray()) || 1);
  const c = raw.getCenter(new THREE.Vector3());
  const root = new THREE.Group();
  root.add(model);
  root.scale.setScalar(s);
  root.position.set(-c.x * s, -raw.min.y * s, -c.z * s);
  scene.add(root);
  scene.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());

  const labels = new Map<string, LabelMesh>();
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) o.visible = false; // đèn xuất từ phần mềm 3D thường sai cường độ
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // tệp không kèm pháp tuyến sẽ bị AO tô đen: tính pháp tuyến phẳng
    if (!mesh.geometry.getAttribute("normal")) {
      if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();
      mesh.geometry.computeVertexNormals();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clear = mats.some((m) => m.transparent || ((m as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0);
    mesh.castShadow = !clear;
    mesh.receiveShadow = true;
    mesh.userData.clear = clear;
    for (let n: THREE.Object3D | null = mesh; n && n !== root; n = n.parent) {
      const name = String(n.userData.name || n.name);
      if (!LABEL_NAME.test(name)) continue;
      labels.set(mesh.uuid, { mesh, name, geometry: mesh.geometry, material: mesh.material, faces: new Map() });
      break;
    }
  });

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  const resetView = () => {
    controls.target.set(0, size.y * 0.45, 0);
    camera.position.set(2.8, size.y * 0.65, 8);
    controls.update();
  };

  /* ----- sàn: gương bên dưới, lớp sàn hơi trong bên trên để phản chiếu mờ và nhận bóng ----- */
  const plane = new THREE.PlaneGeometry(60, 60);
  const mirror = new Reflector(plane, { textureWidth: opts.lite ? 512 : 1024, textureHeight: opts.lite ? 512 : 1024, color: 0x999999 });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.006;
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true });
  const floor = new THREE.Mesh(plane, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.003;
  floor.receiveShadow = true;
  scene.add(mirror, floor);

  /* ----- nắng + đèn trần ----- */
  const sun = new THREE.DirectionalLight(0xfff1df, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(opts.lite ? 1024 : 4096);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 30 });
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun);
  const lamps = [-0.3, 0, 0.3].map((k) => {
    const l = new THREE.SpotLight(0xffe4bd, 1, 0, 0.95, 0.7, 2);
    l.position.set(size.x * k, size.y * 0.86, size.z * 0.1);
    l.target.position.set(size.x * k, 0, -size.z * 0.1);
    l.castShadow = !opts.lite;
    l.shadow.mapSize.setScalar(1024);
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 5;
    scene.add(l, l.target);
    return l;
  });

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: opts.lite ? 0 : 4 }));
  const gtao = new GTAOPass(scene, camera);
  gtao.updateGtaoMaterial({ radius: 0.25, distanceExponent: 1.5, thickness: 0.5 });
  const drawAo = gtao.render.bind(gtao);
  gtao.render = (...args: Parameters<typeof drawAo>) => {
    mirror.visible = false;
    drawAo(...args);
    mirror.visible = true;
  };
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(gtao);
  composer.addPass(new OutputPass());

  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };
  const setLight = (l: BoothLight) => {
    const a = (l.azimuth * Math.PI) / 180;
    const e = (l.elevation * Math.PI) / 180;
    sun.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(12);
    sun.intensity = l.sun;
    for (const lamp of lamps) lamp.intensity = l.lamps * 7;
    scene.environmentIntensity = l.env;
    renderer.toneMappingExposure = l.exposure;
    floorMat.opacity = 1 - l.reflect;
    floorMat.color.set(l.dark ? "#1b1d22" : "#c9cdd3");
    scene.background = new THREE.Color(l.dark ? "#101216" : "#e4e7eb");
    scene.fog = new THREE.Fog(scene.background as THREE.Color, 14, 34);
    gtao.enabled = l.ao;
    invalidate();
  };

  const resize = () => {
    const w = Math.max(2, host.clientWidth);
    const h = Math.max(2, host.clientHeight);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    invalidate();
  };

  /* ----- chọn và thay nhãn ----- */
  const facing = (m: LabelMesh, n: THREE.Vector3) => [...m.faces].find(([, f]) => f.normal.dot(n) > 0.9)?.[0];
  const targets = new Map<string, { item: LabelMesh; normal: THREE.Vector3 }>();
  const target = (item: LabelMesh, normal: THREE.Vector3): LabelTarget => {
    const key = facing(item, normal) ?? `${item.mesh.uuid}:${normal.toArray().map((v) => v.toFixed(1))}`;
    const face = item.faces.get(key);
    targets.set(key, { item, normal: face?.normal ?? normal });
    return { key, name: item.name, aspect: measure(item.mesh, item.geometry, face?.normal ?? normal).aspect, hasUv: !!item.geometry.getAttribute("uv"), image: face?.image ?? null, fit: face?.fit ?? DEFAULT_FIT };
  };

  const rebuild = (item: LabelMesh) => {
    const { mesh } = item;
    if (mesh.geometry !== item.geometry) mesh.geometry.dispose();
    mesh.geometry = item.geometry;
    mesh.material = item.material;
    const faces = [...item.faces.values()];
    if (!faces.length) return;
    const whole = faces.find((f) => f.fit.useUv);
    if (whole) {
      mesh.material = whole.mat;
      return;
    }
    const geo = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
    geo.clearGroups();
    const uvOld = geo.getAttribute("uv");
    const uv = new Float32Array(geo.getAttribute("position").count * 2);
    if (uvOld) for (let i = 0; i < uvOld.count; i++) uv.set([uvOld.getX(i), uvOld.getY(i)], i * 2);
    const owner: number[] = new Array(uv.length / 6).fill(0);
    faces.forEach((f, k) => {
      const m = measure(mesh, geo, f.normal);
      const min = m.box.min;
      const d = m.box.getSize(new THREE.Vector2());
      m.tris.forEach((t, i) => {
        if (!m.on[i]) return;
        owner[i] = k + 1;
        t.pts.forEach((p, j) => uv.set([(p.dot(m.right) - min.x) / d.x, (p.dot(m.up) - min.y) / d.y], (t.ids[j] as number) * 2));
      });
    });
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const index: number[] = [];
    for (let g = 0; g <= faces.length; g++) {
      const start = index.length;
      owner.forEach((o, t) => o === g && index.push(t * 3, t * 3 + 1, t * 3 + 2));
      if (index.length > start) geo.addGroup(start, index.length - start, g);
    }
    geo.setIndex(index);
    const base = Array.isArray(item.material) ? item.material[0] : item.material;
    mesh.geometry = geo;
    mesh.material = [base as THREE.Material, ...faces.map((f) => f.mat)];
  };

  const dropFace = (f?: Face) => {
    f?.mat.map?.dispose();
    f?.mat.dispose();
  };

  const apply = (key: string, image: HTMLImageElement, fit: Fit) => {
    const t = targets.get(key);
    if (!t) return;
    const { item, normal } = t;
    const orig = (Array.isArray(item.material) ? item.material[0] : item.material) as THREE.MeshStandardMaterial;
    const om = orig.map?.image as { width: number; height: number } | undefined;
    const aspect = fit.useUv ? (om ? om.width / om.height : 1) : measure(item.mesh, item.geometry, normal).aspect;
    const canvas = document.createElement("canvas");
    drawLabel(canvas, image, aspect, fit, Math.min(opts.lite ? 1024 : 2048, renderer.capabilities.maxTextureSize));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    map.flipY = !fit.useUv; // UV của glTF tính từ trên xuống
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0, side: orig.side });
    // dùng UV của mô hình thì ảnh phủ cả vật thể nên bỏ các mặt đã dán riêng
    for (const [k, f] of item.faces) {
      if (!fit.useUv && !f.fit.useUv && k !== key) continue;
      dropFace(f);
      item.faces.delete(k);
    }
    item.faces.set(key, { normal, image, fit, mat });
    rebuild(item);
    invalidate();
  };

  const restore = (key: string) => {
    const t = targets.get(key);
    if (!t) return;
    dropFace(t.item.faces.get(key));
    t.item.faces.delete(key);
    rebuild(t.item);
    invalidate();
  };

  /** Mở từ danh sách: lấy mặt lớn nhất đang quay về phía máy ảnh. */
  const pickByName = (uuid: string) => {
    const item = labels.get(uuid);
    if (!item) return;
    const center = new THREE.Box3().setFromObject(item.mesh).getCenter(new THREE.Vector3());
    const view = camera.position.clone().sub(center).normalize();
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].map((d) => new THREE.Vector3(...(d as [number, number, number])));
    const pos = item.geometry.getAttribute("position");
    // pháp tuyến thật của các tam giác (kể cả mặt nghiêng) cùng 5 hướng cơ bản
    for (let t = 0; t < Math.min(200, (item.geometry.index?.count ?? pos.count) / 3); t++) {
      const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, item.geometry.index ? item.geometry.index.getX(t * 3 + k) : t * 3 + k).applyMatrix4(item.mesh.matrixWorld));
      dirs.push(new THREE.Triangle(a, b, d).getNormal(new THREE.Vector3()));
    }
    let best = view;
    let score = 0;
    for (const n of dirs) {
      if (n.dot(view) <= 0.05) continue;
      const m = measure(item.mesh, item.geometry, n);
      const d = m.box.getSize(new THREE.Vector2());
      const v = m.on.some(Boolean) ? d.x * d.y * n.dot(view) : 0;
      if (v > score) [best, score] = [n, v];
    }
    opts.onPick(target(item, best));
  };

  const ray = new THREE.Raycaster();
  const hit = (e: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    for (const h of ray.intersectObject(root, true)) {
      const item = labels.get(h.object.uuid);
      if (item && h.face) {
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (n.dot(ray.ray.direction) > 0) n.negate();
        return { item, n };
      }
      if (!h.object.userData.clear) return null; // nhìn xuyên qua kính
    }
    return null;
  };

  const outline = new THREE.Box3Helper(new THREE.Box3(), 0x2f6bff);
  outline.visible = false;
  scene.add(outline);
  let down = { x: 0, y: 0 };
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const h = hit(e);
    if (h) opts.onPick(target(h.item, h.n));
  };
  const onMove = (e: PointerEvent) => {
    if (e.buttons) return;
    const h = hit(e);
    if (h) outline.box.setFromObject(h.item.mesh);
    if (outline.visible || h) invalidate();
    outline.visible = !!h;
    renderer.domElement.style.cursor = h ? "pointer" : "";
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("pointermove", onMove);

  host.appendChild(renderer.domElement);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resetView();
  resize();

  let raf = 0;
  let running = false;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (controls.update() || dirty) {
      dirty = false;
      composer.render();
    }
  };
  const setActive = (on: boolean) => {
    if (on === running) return;
    running = on;
    if (on) {
      invalidate();
      loop();
    } else cancelAnimationFrame(raf);
  };
  setActive(true);

  /** Xuất PNG, cạnh dài tối đa 3840 px. */
  const snapshot = () =>
    new Promise<Blob | null>((done) => {
      const ratio = renderer.getPixelRatio();
      const big = Math.min(3840, renderer.capabilities.maxTextureSize) / Math.max(host.clientWidth, host.clientHeight);
      renderer.setPixelRatio(big);
      outline.visible = false;
      resize();
      composer.render();
      renderer.domElement.toBlob(done, "image/png");
      renderer.setPixelRatio(ratio);
      resize();
    });

  const dispose = () => {
    setActive(false);
    ro.disconnect();
    controls.dispose();
    for (const item of labels.values()) for (const f of item.faces.values()) dropFace(f);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose();
        mat.dispose();
      }
    });
    mirror.dispose();
    gtao.dispose();
    composer.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  return { labels: [...labels].map(([id, l]) => ({ id, name: l.name })), setLight, setActive, resetView, apply, restore, pickByName, snapshot, dispose };
}

export type Booth = Awaited<ReturnType<typeof createBooth>>;
