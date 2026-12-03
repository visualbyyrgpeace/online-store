/**
 * CHỈNH SÂU VẬT LIỆU của 3D Studio (nước / nhựa / thủy tinh).
 *
 * Đây là bản chuyển của hàm updateEntry() trong engine Material Studio (app.js): cùng công thức,
 * cùng thông số, nên chỉnh ở đây cho ra đúng hình ảnh như khi chỉnh trong Material Studio.
 * Chỉ dùng các thuộc tính chuẩn của MeshPhysicalMaterial trên vật liệu mà viewer.js đã nạp,
 * không import thêm bản Three nào khác.
 *
 * Phần "độ sâu theo đường đi thật" của nước dùng hai hàm setLiquid / setLiquidBounds mà
 * public/3d-studio/viewer.js xuất ra qua window.MaterialViewer (bản viewer.js mới).
 */
import type { LiveMat, LivePhysical, Rgb } from "@/lib/studio-3d-glb";
import type { Col, Mat, PartStore, Viewer } from "@/lib/studio-3d";

export type TuneKind = "plastic" | "glass" | "water";
export type TuneParams = Record<string, number | string | boolean>;

export const KIND_LABEL: Record<TuneKind, string> = { plastic: "Nhựa", glass: "Thủy tinh", water: "Nước" };

/* ---------- mô tả các ô chỉnh (giống bảng "Vật liệu" của Material Studio) ---------- */

export type FieldDef = {
  k: string;
  label: string;
  group: string;
  type: "color" | "range" | "check";
  min?: number;
  max?: number;
  step?: number;
  /** Chỉ hiện ô này khi điều kiện đúng. */
  when?: (p: TuneParams) => boolean;
  /** Ô màu có chế độ "tự động" (giá trị rỗng = để engine tự tính). */
  auto?: boolean;
};

const range = (k: string, label: string, group: string, min: number, max: number, step: number, when?: FieldDef["when"]): FieldDef => ({
  k, label, group, type: "range", min, max, step, when,
});
const color = (k: string, label: string, group: string, auto = false, when?: FieldDef["when"]): FieldDef => ({ k, label, group, type: "color", auto, when });
const check = (k: string, label: string, group: string): FieldDef => ({ k, label, group, type: "check" });
const trans = (p: TuneParams) => Number(p.transmission) > 0;

export const TUNE_FIELDS: Record<TuneKind, FieldDef[]> = {
  plastic: [
    color("color", "Màu nhựa", "Màu và bề mặt"),
    range("roughness", "Độ nhám", "Màu và bề mặt", 0, 1, 0.005),
    range("clearcoat", "Lớp bóng (clearcoat)", "Màu và bề mặt", 0, 1, 0.01),
    range("clearcoatRoughness", "Nhám lớp bóng", "Màu và bề mặt", 0, 1, 0.01),
    range("specular", "Cường độ phản chiếu", "Màu và bề mặt", 0, 1, 0.01),
    range("sheen", "Sheen (bề mặt mềm)", "Màu và bề mặt", 0, 1, 0.01),
    range("transmission", "Độ trong (xuyên sáng)", "Độ trong", 0, 1, 0.01),
    range("thickness", "Độ dày (x đường kính)", "Độ trong", 0, 1, 0.005, trans),
    range("absorb", "Độ đậm màu khi trong", "Độ trong", 0, 1, 0.01, trans),
    range("ior", "IOR (chiết suất)", "Độ trong", 1, 2, 0.005),
    range("opacity", "Độ đục tổng", "Độ trong", 0.05, 1, 0.01),
    check("double", "Hai mặt (vỏ mỏng, nhìn xuyên)", "Độ trong"),
  ],
  glass: [
    color("color", "Màu kính", "Màu"),
    range("absorb", "Độ đậm màu (hấp thụ)", "Màu", 0, 1, 0.01),
    range("tint", "Phủ màu lớp mặt", "Màu", 0, 1, 0.01),
    range("thickness", "Độ dày (x đường kính)", "Khúc xạ", 0, 1, 0.005),
    range("ior", "IOR (kính ≈ 1.52)", "Khúc xạ", 1, 2.4, 0.005),
    range("dispersion", "Tán sắc", "Khúc xạ", 0, 5, 0.05),
    range("roughness", "Độ nhám (kính mờ)", "Bề mặt", 0, 0.8, 0.005),
    range("specular", "Cường độ phản chiếu", "Bề mặt", 0, 1, 0.01),
    check("double", "Hai mặt (vỏ mỏng, nhìn xuyên)", "Bề mặt"),
  ],
  water: [
    color("color", "Màu nước", "Màu cơ bản"),
    check("exact", "Màu chuẩn (ra đúng màu đã chọn)", "Màu cơ bản"),
    range("hue", "Chỉnh sắc độ (xoay màu)", "Màu cơ bản", -90, 90, 1),
    range("sat", "Độ bão hòa", "Màu cơ bản", 0, 2, 0.01),
    range("light", "Độ sáng của màu", "Màu cơ bản", 0.3, 1.7, 0.01),
    range("tint", "Phủ màu lớp mặt", "Màu cơ bản", 0, 1, 0.01, (p) => p.exact !== true),
    range("absorb", "Độ đậm màu theo độ dày", "Màu chỗ dày", 0, 1, 0.01),
    color("deepColor", "Màu chỗ dày (đáy, giữa chai)", "Màu chỗ dày", true, (p) => p.exact !== true),
    range("deepSat", "Đậm và rực hơn ở chỗ dày", "Màu chỗ dày", 0, 1, 0.01, (p) => p.exact !== true),
    range("turbidity", "Độ đục (tán xạ bên trong)", "Độ đục và chiều sâu", 0, 1, 0.01),
    color("scatterColor", "Màu ánh sáng tán xạ (nước đục)", "Độ đục và chiều sâu", true, (p) => p.exact !== true),
    range("chord", "Độ sâu theo đường đi thật (đáy, giữa đục hơn mép)", "Độ đục và chiều sâu", 0, 1, 0.01),
    range("thickness", "Độ dày (x đường kính)", "Khúc xạ", 0, 1.5, 0.01),
    range("ior", "IOR (nước = 1.333)", "Khúc xạ", 1, 1.6, 0.002),
    range("bend", "Độ bẻ cong khúc xạ (méo nền)", "Khúc xạ", 0, 3, 0.05),
    range("surface", "Lớp mặt bóng (phản chiếu sắc)", "Bề mặt", 0, 1, 0.01),
    range("roughness", "Độ nhám bề mặt", "Bề mặt", 0, 0.3, 0.002),
    range("specular", "Cường độ phản chiếu", "Bề mặt", 0, 1, 0.01),
    check("double", "Hai mặt (để thấy qua vỏ chai)", "Bề mặt"),
  ],
};

export const DEFAULT_PARAMS: Record<TuneKind, TuneParams> = {
  plastic: { color: "#2f6fe0", roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.08, specular: 1, ior: 1.46, sheen: 0, transmission: 0, thickness: 0.05, absorb: 0.3, opacity: 1, double: false },
  glass: { color: "#e4f4ee", tint: 0, absorb: 0.15, thickness: 0.08, ior: 1.52, roughness: 0, specular: 1, dispersion: 0, double: true },
  water: { color: "#8fd0ff", exact: true, tint: 0.35, absorb: 0.5, thickness: 0.7, ior: 1.333, roughness: 0.02, specular: 1, double: true, turbidity: 0, deepSat: 0, surface: 0, chord: 0, bend: 1, hue: 0, sat: 1, light: 1, deepColor: "", scatterColor: "" },
};

/** Mẫu nhanh lấy nguyên từ Material Studio. */
export const TUNE_PRESETS: Record<TuneKind, { name: string; p: TuneParams }[]> = {
  plastic: [
    {"name": "Nhựa bóng đặc (ABS / PP)", "p": {"roughness": 0.25, "clearcoat": 0.8, "clearcoatRoughness": 0.05, "transmission": 0, "sheen": 0, "specular": 1, "opacity": 1, "double": false}},
    {"name": "Nhựa mờ đục", "p": {"roughness": 0.6, "clearcoat": 0, "transmission": 0, "sheen": 0, "specular": 0.8, "opacity": 1, "double": false}},
    {"name": "Nhựa PET trong", "p": {"color": "#ffffff", "roughness": 0.05, "clearcoat": 0, "transmission": 1, "thickness": 0.03, "ior": 1.575, "absorb": 0, "sheen": 0, "specular": 1, "opacity": 1, "double": true}},
    {"name": "Nhựa mờ trong (frosted)", "p": {"color": "#ffffff", "roughness": 0.45, "clearcoat": 0, "transmission": 0.9, "thickness": 0.06, "ior": 1.5, "absorb": 0.1, "sheen": 0, "specular": 1, "opacity": 1, "double": true}},
    {"name": "PET chai nước (trong, hơi ngả xanh)", "p": {"color": "#eef8f8", "roughness": 0.035, "clearcoat": 0.85, "clearcoatRoughness": 0.02, "transmission": 1, "thickness": 0.02, "ior": 1.575, "absorb": 0.06, "sheen": 0, "specular": 1, "opacity": 1, "double": true}},
    {"name": "PET chai thực tế (hơi sương)", "p": {"color": "#f2f7f7", "roughness": 0.1, "clearcoat": 0.85, "clearcoatRoughness": 0.03, "transmission": 0.96, "thickness": 0.025, "ior": 1.575, "absorb": 0.08, "sheen": 0, "specular": 1, "opacity": 1, "double": true}},
    {"name": "Nắp HDPE trắng sữa (bán mờ)", "p": {"color": "#f1f1ee", "roughness": 0.4, "clearcoat": 0.22, "clearcoatRoughness": 0.28, "transmission": 0.12, "thickness": 0.04, "ior": 1.54, "absorb": 0.25, "sheen": 0.1, "specular": 0.9, "opacity": 1, "double": false}},
    {"name": "Nắp PP màu bóng khuôn ép", "p": {"roughness": 0.3, "clearcoat": 0.35, "clearcoatRoughness": 0.15, "transmission": 0, "sheen": 0.05, "specular": 1, "ior": 1.49, "opacity": 1, "double": false}},
    {"name": "Cao su / silicone mềm", "p": {"roughness": 0.85, "clearcoat": 0, "transmission": 0, "sheen": 0.6, "specular": 0.5, "opacity": 1, "double": false}},
  ],
  glass: [
    {"name": "Kính trong", "p": {"color": "#ffffff", "tint": 0, "absorb": 0, "roughness": 0, "ior": 1.52, "thickness": 0.08}},
    {"name": "Kính xanh lục nhạt", "p": {"color": "#9fdcc0", "tint": 0, "absorb": 0.4, "roughness": 0, "ior": 1.52, "thickness": 0.1}},
    {"name": "Kính hổ phách", "p": {"color": "#d9822b", "tint": 0.1, "absorb": 0.6, "roughness": 0, "ior": 1.52, "thickness": 0.1}},
    {"name": "Kính xanh coban", "p": {"color": "#2b4fd0", "tint": 0.1, "absorb": 0.6, "roughness": 0, "ior": 1.52, "thickness": 0.1}},
    {"name": "Kính mờ (nhám)", "p": {"color": "#ffffff", "tint": 0, "absorb": 0, "roughness": 0.35, "ior": 1.52, "thickness": 0.08}},
  ],
  water: [
    {"name": "Nước lọc tự nhiên (xanh nhạt khi dày)", "p": {"color": "#e8f6fb", "tint": 0, "absorb": 0.1, "deepColor": "#6fc3e6", "deepSat": 0.2, "thickness": 1, "ior": 1.333, "roughness": 0, "specular": 1, "turbidity": 0, "surface": 0.3, "chord": 0.1, "bend": 1.3, "double": true}},
    {"name": "Cola / nước ngọt nâu", "p": {"color": "#3a1608", "tint": 0.25, "absorb": 0.9, "deepColor": "#7a2c0c", "deepSat": 0.5, "thickness": 0.9, "ior": 1.345, "roughness": 0.01, "specular": 1, "turbidity": 0.02, "surface": 1, "chord": 0.2, "bend": 0.9, "double": true}},
    {"name": "Cà phê đen", "p": {"color": "#2a1a10", "tint": 0.35, "absorb": 0.92, "deepColor": "#4a230c", "deepSat": 0.3, "thickness": 0.9, "ior": 1.34, "roughness": 0.01, "specular": 1, "turbidity": 0.1, "surface": 1, "chord": 0.2, "bend": 0.6, "double": true}},
    {"name": "Cà phê sữa", "p": {"color": "#b98a62", "tint": 0.6, "absorb": 0.5, "scatterColor": "#d9b48a", "deepSat": 0.3, "thickness": 0.8, "ior": 1.35, "roughness": 0.02, "specular": 1, "turbidity": 0.85, "surface": 1, "chord": 0.5, "bend": 0.3, "double": true}},
    {"name": "Trà xanh", "p": {"color": "#b9c23a", "tint": 0.12, "absorb": 0.5, "deepColor": "#7f8a1a", "deepSat": 0.5, "thickness": 0.9, "ior": 1.34, "roughness": 0.01, "specular": 1, "turbidity": 0.06, "surface": 0.7, "chord": 0.4, "bend": 1, "double": true}},
    {"name": "Nước nho / mận", "p": {"color": "#5a1a5f", "tint": 0.2, "absorb": 0.8, "deepColor": "#3d0f4a", "deepSat": 0.6, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 1, "turbidity": 0.2, "surface": 1, "chord": 0.4, "bend": 0.9, "double": true}},
    {"name": "Nước chanh / soda chanh", "p": {"color": "#e9f3d0", "tint": 0.1, "absorb": 0.2, "thickness": 1, "ior": 1.335, "roughness": 0.01, "specular": 1, "turbidity": 0.05, "deepSat": 0.2, "surface": 0.6, "chord": 0.2, "bend": 1.2, "double": true}},
    {"name": "Nước lọc (trong suốt)", "p": {"color": "#d4ecf6", "tint": 0, "absorb": 0.04, "thickness": 1, "ior": 1.333, "roughness": 0, "specular": 1, "turbidity": 0, "deepSat": 0, "surface": 0, "chord": 0, "bend": 1.3, "double": true}},
    {"name": "Nước khoáng (xanh rất nhẹ)", "p": {"color": "#b8e0ee", "tint": 0.02, "absorb": 0.14, "thickness": 1, "ior": 1.333, "roughness": 0, "specular": 1, "turbidity": 0.02, "deepSat": 0.2, "surface": 0, "chord": 0.2, "bend": 1.3, "double": true}},
    {"name": "Nước ép táo (vàng, trong)", "p": {"color": "#e6b02e", "tint": 0.14, "absorb": 0.55, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 1, "turbidity": 0.12, "deepSat": 0.7, "surface": 1, "chord": 0.5, "bend": 1, "double": true}},
    {"name": "Nước cam (đục nhẹ)", "p": {"color": "#f08a1a", "tint": 0.28, "absorb": 0.7, "thickness": 0.9, "ior": 1.345, "roughness": 0.02, "specular": 1, "turbidity": 0.45, "deepSat": 0.6, "surface": 1, "chord": 0.5, "bend": 1, "double": true}},
    {"name": "Nước trái cây đỏ (đục nhẹ)", "p": {"color": "#d4202c", "tint": 0.22, "absorb": 0.62, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 1, "turbidity": 0.3, "deepSat": 0.7, "surface": 1, "chord": 0.45, "bend": 1, "double": true}},
    {"name": "Đỏ đậm (dâu / mận)", "p": {"exact": true, "color": "#aa1228", "absorb": 0.5, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 0.6, "turbidity": 0.15, "surface": 0.5, "chord": 0.4, "bend": 0.9, "double": true}},
    {"name": "Nước ép lựu", "p": {"exact": true, "color": "#96122c", "absorb": 0.5, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 0.6, "turbidity": 0.1, "surface": 0.5, "chord": 0.4, "bend": 1, "double": true}},
    {"name": "Nước ép dưa hấu", "p": {"exact": true, "color": "#f05564", "absorb": 0.5, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 0.7, "turbidity": 0.3, "surface": 0.7, "chord": 0.4, "bend": 0.8, "double": true}},
    {"name": "Nước ép cà chua", "p": {"exact": true, "color": "#d43620", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.7, "surface": 0.7, "chord": 0.45, "bend": 0.3, "double": true}},
    {"name": "Nước ép cà rốt", "p": {"exact": true, "color": "#eb7d19", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.025, "specular": 0.6, "turbidity": 0.5, "surface": 0.7, "chord": 0.45, "bend": 0.5, "double": true}},
    {"name": "Nước chanh dây", "p": {"exact": true, "color": "#f5aa28", "absorb": 0.5, "thickness": 0.9, "ior": 1.345, "roughness": 0.02, "specular": 0.7, "turbidity": 0.3, "surface": 0.7, "chord": 0.4, "bend": 0.9, "double": true}},
    {"name": "Nước ép dứa", "p": {"exact": true, "color": "#f5d04b", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.025, "specular": 0.7, "turbidity": 0.45, "surface": 0.7, "chord": 0.4, "bend": 0.6, "double": true}},
    {"name": "Nước ép táo đục", "p": {"exact": true, "color": "#dcb955", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.025, "specular": 0.7, "turbidity": 0.4, "surface": 0.7, "chord": 0.4, "bend": 0.7, "double": true}},
    {"name": "Nước mía", "p": {"exact": true, "color": "#d2c369", "absorb": 0.5, "thickness": 0.9, "ior": 1.345, "roughness": 0.02, "specular": 0.7, "turbidity": 0.4, "surface": 0.6, "chord": 0.4, "bend": 0.7, "double": true}},
    {"name": "Nước ép rau xanh (cần tây / cải)", "p": {"exact": true, "color": "#82aa3c", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.55, "surface": 0.7, "chord": 0.4, "bend": 0.5, "double": true}},
    {"name": "Nước ép ổi hồng", "p": {"exact": true, "color": "#f29aa5", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.65, "surface": 0.7, "chord": 0.45, "bend": 0.4, "double": true}},
    {"name": "Nước dừa tươi (trong, hơi đục)", "p": {"exact": true, "color": "#ecead8", "absorb": 0.5, "thickness": 0.9, "ior": 1.336, "roughness": 0.015, "specular": 0.8, "turbidity": 0.1, "surface": 0.4, "chord": 0.2, "bend": 1.1, "double": true}},
    {"name": "Sữa chua uống", "p": {"exact": true, "color": "#f8f4ea", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 1, "surface": 0.7, "chord": 0.2, "bend": 0.1, "double": true}},
    {"name": "Sữa đậu nành", "p": {"exact": true, "color": "#f0e4c3", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.9, "surface": 0.7, "chord": 0.3, "bend": 0.2, "double": true}},
    {"name": "Sữa yến mạch (ngả be)", "p": {"exact": true, "color": "#f0e8d6", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.95, "surface": 0.7, "chord": 0.25, "bend": 0.15, "double": true}},
    {"name": "Sữa dâu", "p": {"exact": true, "color": "#f5b4c3", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 1, "surface": 0.7, "chord": 0.2, "bend": 0.1, "double": true}},
    {"name": "Sữa socola", "p": {"exact": true, "color": "#7d4e34", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 1, "surface": 0.7, "chord": 0.2, "bend": 0.1, "double": true}},
    {"name": "Trà sữa", "p": {"exact": true, "color": "#cd9b70", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.85, "surface": 0.7, "chord": 0.35, "bend": 0.25, "double": true}},
    {"name": "Sữa matcha", "p": {"exact": true, "color": "#aac06e", "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.03, "specular": 0.6, "turbidity": 0.9, "surface": 0.7, "chord": 0.3, "bend": 0.2, "double": true}},
    {"name": "Nước hồng (dưa hấu / dâu)", "p": {"color": "#ee5876", "tint": 0.25, "absorb": 0.55, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 1, "turbidity": 0.35, "deepSat": 0.6, "surface": 1, "chord": 0.45, "bend": 1, "double": true}},
    {"name": "Trà (nâu trong)", "p": {"color": "#a8581c", "tint": 0.1, "absorb": 0.6, "thickness": 0.9, "ior": 1.34, "roughness": 0.01, "specular": 1, "turbidity": 0.05, "deepSat": 0.6, "surface": 0.6, "chord": 0.4, "bend": 1, "double": true}},
    {"name": "Nước ép đục đậm (xoài / cà chua)", "p": {"color": "#f2a00f", "tint": 0.4, "absorb": 0.5, "thickness": 0.9, "ior": 1.35, "roughness": 0.02, "specular": 1, "turbidity": 0.75, "deepSat": 0.5, "surface": 1, "chord": 0.6, "bend": 0.5, "double": true}},
    {"name": "Nước dừa (trắng đục nhẹ)", "p": {"color": "#eee9dd", "tint": 0.5, "absorb": 0.15, "thickness": 0.9, "ior": 1.34, "roughness": 0.02, "specular": 1, "turbidity": 0.55, "deepSat": 0, "surface": 1, "chord": 0.5, "bend": 0.7, "double": true}},
    {"name": "Sữa tươi (đục hoàn toàn)", "p": {"color": "#f6f3ec", "tint": 0.9, "absorb": 0.15, "thickness": 0.8, "ior": 1.35, "roughness": 0.02, "specular": 1, "turbidity": 1, "deepSat": 0, "surface": 1, "chord": 0.3, "bend": 0.1, "double": true}},
    {"name": "Sữa / chất lỏng đục", "p": {"color": "#f3eee4", "tint": 0.8, "absorb": 0.2, "thickness": 0.8, "ior": 1.35, "roughness": 0.02, "specular": 1, "turbidity": 0.9, "deepSat": 0, "surface": 1, "chord": 0.55, "bend": 0.3, "double": true}},
  ],
};

/* ---------- màu (tính trong không gian tuyến tính, đúng như THREE.Color) ---------- */

type RGB = [number, number, number];
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const s2l = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function hexToLin(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const n = (i: number) => s2l(parseInt(full.slice(i, i + 2), 16) / 255 || 0);
  return [n(0), n(2), n(4)];
}

function rgbToHsl([r, g, b]: RGB): RGB {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb([h, s, l]: RGB): RGB {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

/** Nước ép ngoài đời ở chỗ dày có màu sâu và rực hơn chỗ mỏng. */
function deepenRGB(c: RGB, s: number): RGB {
  if (!(s > 0)) return c;
  const [h, sat, l] = rgbToHsl(c);
  return hslToRgb([h, Math.min(1, sat * (1 + s)), Math.max(0.04, l * (1 - 0.35 * s))]);
}

/** Xoay sắc độ (độ), nhân độ bão hòa và độ sáng, tính trong HSL tuyến tính như deepenRGB. */
function adjustRGB(c: RGB, hueDeg: number, sat: number, light: number): RGB {
  if (hueDeg === 0 && sat === 1 && light === 1) return c;
  const [h, s, l] = rgbToHsl(c);
  const nh = (((h + hueDeg / 360) % 1) + 1) % 1;
  return hslToRgb([nh, clamp01(s * sat), clamp01(l * light)]);
}

const lerp3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mixWhiteRGB = (c: RGB, t: number): RGB => lerp3([1, 1, 1], c, t);

/* ---------- kiểu tối thiểu của vật liệu / hộp bao ---------- */

type LinCol = Col & { setRGB(r: number, g: number, b: number): Col; copy(c: Col): Col };
type PhysMat = Mat & {
  metalness: number;
  side: number;
  ior: number;
  specularIntensity: number;
  thickness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColor: LinCol;
  transmission: number;
  dispersion: number;
  opacity: number;
  transparent: boolean;
  color: LinCol;
  attenuationColor: LinCol;
  attenuationDistance: number;
};
type MeshLike = { renderOrder: number; material?: Mat | Mat[] };
type BoxLike = {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  setFromObject(o: unknown): BoxLike;
  union(b: BoxLike): BoxLike;
  isEmpty(): boolean;
};
type LiquidApi = {
  setLiquid?: (m: unknown, o: { chord: number; blur: number }) => void;
  setLiquidBounds?: (m: unknown, box: BoxLike, ref: number) => void;
  Box3?: new () => BoxLike;
};
const liquidApi = (): LiquidApi | undefined =>
  typeof window === "undefined" ? undefined : (window as unknown as { MaterialViewer?: LiquidApi }).MaterialViewer;

const FRONT = 0;
const DOUBLE = 2;
const renderOrderOf = (kind: unknown) => (kind === "water" ? 0 : kind === "plastic" ? 1 : kind === "glass" ? 2 : 0);

/* ---------- trạng thái mỗi vật liệu ---------- */

type Snapshot = {
  color: Col; attColor: Col; sheenColor: Col;
  attDist: number; thickness: number; ior: number; specular: number; roughness: number;
  clearcoat: number; clearcoatRoughness: number; sheen: number; sheenRoughness: number;
  transmission: number; dispersion: number; opacity: number; transparent: boolean;
  side: number; metalness: number; kind: unknown; chord: unknown; blur: unknown;
};

export type TuneEntry = {
  id: number; // chỉ số vật liệu trong PartStore
  mat: PhysMat;
  kind: TuneKind;
  baseKind: TuneKind;
  params: TuneParams;
  baseParams: TuneParams;
  /** Chỉ nước: hệ số nhân khoảng hấp thụ, do thanh "Nhạt ↔ Đậm" ở mục Màu nước đặt. */
  densityFactor: number;
  /** Thuộc tính chung chỉnh trực tiếp (kim loại, lớp bóng, sheen, xuyên sáng...), chồng lên công thức của loại vật liệu. */
  over: Record<string, number>;
  unit: number;
  bounds: BoxLike | null;
  meshes: { o: MeshLike; ro: number }[];
  snap: Snapshot;
  sig: string;
};

export type TuneInfo = {
  id: number;
  name: string;
  kind: TuneKind;
  canSwitch: boolean;
  params: TuneParams;
  /** Giá trị đang chỉnh tay ở mục Thuộc tính chung. */
  over: Record<string, number>;
  /** Giá trị thật hiện có trên vật liệu (để thanh trượt Thuộc tính chung hiện đúng số). */
  live: Record<string, number>;
};

export const tuneInfo = (e: TuneEntry): TuneInfo => ({
  id: e.id,
  name: e.mat.name || KIND_LABEL[e.baseKind],
  kind: e.kind,
  canSwitch: e.baseKind !== "water",
  params: { ...e.params },
  over: { ...e.over },
  live: {
    metalness: e.mat.metalness,
    clearcoat: e.mat.clearcoat,
    clearcoatRoughness: e.mat.clearcoatRoughness,
    sheen: e.mat.sheen,
    transmission: e.mat.transmission,
    dispersion: e.mat.dispersion,
    opacity: e.mat.opacity,
  },
});

const num = (p: TuneParams, k: string, d = 0) => (typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : d);
const str = (p: TuneParams, k: string, d: string) => (typeof p[k] === "string" ? (p[k] as string) : d);

const absorbDist = (a: number, unit: number) => (a <= 0.001 ? Infinity : unit * (0.05 + Math.pow(1 - Math.min(a, 1), 2) * 10));
const sigOf = (m: PhysMat) =>
  [m.transmission > 0, m.clearcoat > 0, m.sheen > 0, m.dispersion > 0, m.side, m.transparent, m.attenuationDistance === Infinity].join();

/* ---------- dựng danh sách từ model vừa nạp ---------- */

function cleanParams(raw: unknown): TuneParams {
  const out: TuneParams = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") out[k] = v;
    }
  }
  return out;
}

export function buildTunes(v: Viewer, store: PartStore, cfg: Record<string, unknown>): TuneEntry[] {
  const cfgMats = Array.isArray(cfg.materials) ? (cfg.materials as { name?: string; kind?: string; params?: unknown }[]) : [];
  const api = liquidApi();
  const entries: TuneEntry[] = [];
  const byMat = new Map<Mat, TuneEntry>();

  store.mats.forEach((m, id) => {
    const rv = m.userData?.rvKind;
    if (rv !== "water" && rv !== "plastic" && rv !== "glass") return;
    const kind: TuneKind = rv;
    const fromCfg = cleanParams(cfgMats.find((c) => c.name === m.name && c.kind === kind)?.params);
    const params: TuneParams = { ...DEFAULT_PARAMS[kind], ...fromCfg };
    // cấu hình đã lưu từ bản cũ (chưa có "exact"): giữ nguyên hình ảnh cũ cho tới khi người dùng chọn màu mới
    if (kind === "water" && Object.keys(fromCfg).length && fromCfg.exact === undefined) params.exact = false;
    const pm = m as PhysMat;
    const e: TuneEntry = {
      id,
      mat: pm,
      kind,
      baseKind: kind,
      params,
      baseParams: { ...params },
      densityFactor: 1,
      over: {},
      unit: 0,
      bounds: null,
      meshes: [],
      sig: sigOf(pm),
      snap: {
        color: pm.color.clone(), attColor: pm.attenuationColor.clone(), sheenColor: pm.sheenColor.clone(),
        attDist: pm.attenuationDistance, thickness: pm.thickness, ior: pm.ior, specular: pm.specularIntensity,
        roughness: pm.roughness, clearcoat: pm.clearcoat, clearcoatRoughness: pm.clearcoatRoughness,
        sheen: pm.sheen, sheenRoughness: pm.sheenRoughness, transmission: pm.transmission,
        dispersion: pm.dispersion, opacity: pm.opacity, transparent: pm.transparent,
        side: pm.side, metalness: pm.metalness,
        kind: pm.userData.rvKind, chord: pm.userData.rvChord, blur: pm.userData.rvBlur,
      },
    };
    // đơn vị chiều dài (≈ đường kính chai): rvRef do Material Studio ghi vào GLB, hoặc suy từ độ dày
    const ref = pm.userData.rvRef;
    if (typeof ref === "number" && ref > 0) e.unit = ref;
    else if (typeof params.thickness === "number" && params.thickness > 0 && pm.thickness > 0) e.unit = pm.thickness / params.thickness;
    entries.push(e);
    byMat.set(m, e);
  });
  if (!entries.length) return entries;

  // mesh nào dùng vật liệu nào (để đặt lại thứ tự vẽ khi đổi loại) + hộp bao của nước
  v.root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const e = byMat.get(m);
      if (!e) continue;
      const mo = o as unknown as MeshLike;
      e.meshes.push({ o: mo, ro: mo.renderOrder });
      if (api?.Box3) {
        const b = new api.Box3().setFromObject(o);
        if (!b.isEmpty()) {
          if (e.bounds) e.bounds.union(b);
          else e.bounds = b;
        }
      }
    }
  });

  let shared = entries.find((e) => e.unit > 0)?.unit ?? 0;
  if (!(shared > 0) && api?.Box3) {
    const b = new api.Box3().setFromObject(v.root);
    if (!b.isEmpty()) {
      const s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, c) => a - c);
      const mid = s[1] ?? 0;
      shared = mid > 0 ? mid : 0;
    }
  }
  for (const e of entries) if (!(e.unit > 0)) e.unit = shared > 0 ? shared : 1;
  return entries;
}

/* ---------- áp thông số lên vật liệu (công thức của Material Studio) ---------- */

/**
 * Hệ số phóng của mesh nước trong cảnh. Three.js nhân "thickness" với hệ số này khi tính đoạn đường
 * ánh sáng đi trong nước, nên muốn màu ra đúng thì phải tính cả nó vào khoảng hấp thụ.
 */
function modelScaleOf(e: TuneEntry): number {
  const mw = (e.meshes[0]?.o as unknown as { matrixWorld?: { elements?: ArrayLike<number> } } | undefined)?.matrixWorld?.elements;
  if (!mw || mw.length < 11) return 1;
  const len = (i: number) => Math.hypot(mw[i] ?? 0, mw[i + 1] ?? 0, mw[i + 2] ?? 0);
  const s = (len(0) + len(4) + len(8)) / 3;
  return Number.isFinite(s) && s > 0 ? s : 1;
}

/** Không cho kênh màu hấp thụ bằng 0 tuyệt đối (log(0) = vô cực làm shader ra NaN khi độ dày bằng 0). */
const keepPositive = (c: RGB): RGB => [Math.max(1e-4, c[0]), Math.max(1e-4, c[1]), Math.max(1e-4, c[2])];

/**
 * Cường độ hấp thụ ở chế độ "Màu chuẩn": thanh "Độ đậm màu theo độ dày" = 0,5 nghĩa là ra ĐÚNG màu đã chọn
 * ở thân chai (mũ 1); 0 = không có màu; lớn hơn thì đậm hơn màu chọn, nhỏ hơn thì nhạt hơn.
 */
/** Độ sáng giả định của ánh sáng khuếch tán trên thân chai (để nước đục / sữa ra đúng màu đã chọn). */
const EXACT_DIFFUSE_LIGHT = 0.9;

const exactExponent = (absorb: number) => (absorb <= 0.001 ? 0 : Math.pow(Math.min(absorb, 1) / 0.5, 1.5));

export function applyTune(e: TuneEntry) {
  const m = e.mat;
  const p = e.params;
  const u = e.unit;
  const col = str(p, "color", "#ffffff");

  m.userData.rvKind = e.kind;
  m.metalness = 0;
  m.side = p.double ? DOUBLE : FRONT;
  m.ior = num(p, "ior", 1.5);
  m.specularIntensity = num(p, "specular", 1);
  m.thickness = num(p, "thickness") * u;
  m.attenuationColor.setRGB(...hexToLin(col));

  if (e.kind === "plastic") {
    m.color.setRGB(...hexToLin(col));
    m.roughness = num(p, "roughness");
    m.clearcoat = num(p, "clearcoat");
    m.clearcoatRoughness = num(p, "clearcoatRoughness");
    m.sheen = num(p, "sheen");
    m.sheenRoughness = 0.5;
    m.sheenColor.setRGB(...hexToLin(col));
    m.transmission = num(p, "transmission");
    m.attenuationDistance = absorbDist(m.transmission > 0 ? num(p, "absorb") : 0, u);
    m.dispersion = 0;
    m.opacity = num(p, "opacity", 1);
    m.transparent = m.opacity < 1;
  } else {
    const isWater = e.kind === "water";
    // "Màu chuẩn": màu chọn = màu nhìn thấy ở thân chai (không bị công thức hấp thụ làm nhạt đi)
    const exact = isWater && p.exact === true;
    const tb = isWater ? num(p, "turbidity") : 0;
    // màu cơ bản (nước có thể xoay sắc độ, chỉnh bão hòa và độ sáng)
    let base = hexToLin(col);
    if (isWater) base = adjustRGB(base, num(p, "hue"), num(p, "sat", 1), num(p, "light", 1));
    const deepSat = num(p, "deepSat");
    const deepHex = str(p, "deepColor", "");
    const scatterHex = str(p, "scatterColor", "");
    // đục = một phần ánh sáng bị tán xạ (hiện như màu khuếch tán), phần còn lại xuyên qua
    // chế độ chuẩn: lớp khuếch tán trắng (không nhân thêm màu lần hai), màu chỉ do độ hấp thụ quyết định
    let c = exact ? ([1, 1, 1] as RGB) : mixWhiteRGB(base, num(p, "tint"));
    if (tb > 0) {
      if (exact) {
        // nước đục: phần tán xạ hiện đúng màu chọn (chia cho độ sáng ánh sáng), phần còn lại xuyên qua cũng ra màu chọn
        const target: RGB = [Math.min(1, base[0] / EXACT_DIFFUSE_LIGHT), Math.min(1, base[1] / EXACT_DIFFUSE_LIGHT), Math.min(1, base[2] / EXACT_DIFFUSE_LIGHT)];
        c = lerp3([1, 1, 1], target, Math.min(1, tb * 1.6));
      } else {
        const target = scatterHex ? hexToLin(scatterHex) : deepenRGB(base, deepSat * 0.5);
        c = lerp3(c, target, Math.min(1, tb * 1.6));
      }
    }
    m.color.setRGB(...c);
    m.roughness = Math.min(1, num(p, "roughness") + tb * 0.1);
    m.clearcoat = isWater ? num(p, "surface") : 0;
    m.clearcoatRoughness = 0.02;
    m.sheen = 0;
    m.transmission = isWater ? Math.max(0, 1 - tb * 0.6 - Math.max(0, tb - 0.6)) : 1;
    m.attenuationDistance = absorbDist(num(p, "absorb"), u);
    if (isWater) {
      // độ bẻ cong: nhân độ dày và bù khoảng hấp thụ cùng hệ số để màu nước không đổi
      const bend = Math.max(0.02, num(p, "bend", 1));
      m.thickness = num(p, "thickness") * u * bend;
      // màu chỗ dày: tự động từ màu cơ bản, hoặc màu riêng (nước ngoài đời mỏng thì nhạt, dày thì đậm và đổi tông)
      // chế độ "Màu chuẩn" chỉ dùng màu đã chọn: bỏ qua màu chỗ dày / độ đậm / màu tán xạ còn sót lại từ mẫu cũ
      const deep = exact ? base : deepenRGB(deepHex ? hexToLin(deepHex) : base, deepSat);
      if (exact) {
        // Beer-Lambert: màu thấy = attenuationColor^(đường đi / khoảng hấp thụ).
        // Đặt khoảng hấp thụ = đường đi thật => mũ 1 => màu thấy đúng bằng màu chọn.
        const k = exactExponent(num(p, "absorb"));
        const path = Math.max(m.thickness * modelScaleOf(e), u * 1e-3);
        m.attenuationDistance = k > 0 ? (path / k) * e.densityFactor : Infinity;
        // màu xuyên qua nhân với màu khuếch tán c của vật liệu, nên chia c ra để tích hai thứ đúng bằng màu chọn
        m.attenuationColor.setRGB(...keepPositive([Math.min(1, deep[0] / Math.max(c[0], 1e-4)), Math.min(1, deep[1] / Math.max(c[1], 1e-4)), Math.min(1, deep[2] / Math.max(c[2], 1e-4))]));
      } else {
        if (m.attenuationDistance !== Infinity) m.attenuationDistance *= bend * e.densityFactor;
        m.attenuationColor.setRGB(...deep);
      }
    }
    m.dispersion = num(p, "dispersion");
    m.opacity = 1;
    m.transparent = false;
    if (isWater) {
      const chord = num(p, "chord");
      const blur = tb * 0.25;
      m.userData.rvChord = chord;
      m.userData.rvBlur = blur;
      m.userData.rvRef = u;
      const api = liquidApi();
      api?.setLiquid?.(m, { chord, blur });
      if (e.bounds) api?.setLiquidBounds?.(m, e.bounds, u);
    }
  }
  applyOver(e);
  refreshOrder(e);
  const sig = sigOf(m);
  if (sig !== e.sig) {
    e.sig = sig;
    m.needsUpdate = true;
  }
}

/** Chồng các thuộc tính chung người dùng chỉnh tay lên kết quả của công thức loại vật liệu. */
function applyOver(e: TuneEntry) {
  const m = e.mat;
  const o = e.over;
  if (typeof o.metalness === "number") m.metalness = o.metalness;
  if (typeof o.clearcoat === "number") m.clearcoat = o.clearcoat;
  if (typeof o.clearcoatRoughness === "number") m.clearcoatRoughness = o.clearcoatRoughness;
  if (typeof o.sheen === "number") {
    m.sheen = o.sheen;
    // sheen chỉ thấy được khi có màu sheen (nhựa đã đặt sẵn ở trên, thủy tinh và nước thì chưa)
    m.sheenColor.setRGB(...hexToLin(str(e.params, "color", "#ffffff")));
    if (!(m.sheenRoughness > 0)) m.sheenRoughness = 0.5;
  }
  if (typeof o.transmission === "number") m.transmission = o.transmission;
  if (typeof o.dispersion === "number") m.dispersion = o.dispersion;
  if (typeof o.opacity === "number") {
    m.opacity = o.opacity;
    m.transparent = o.opacity < 1;
  }
}

function refreshOrder(e: TuneEntry) {
  for (const { o } of e.meshes) {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    o.renderOrder = ms.reduce((a, x) => Math.max(a, renderOrderOf(x.userData?.rvKind)), 0);
  }
}

/* ---------- thao tác cho giao diện ---------- */

export function setTuneParam(e: TuneEntry, k: string, value: number | string | boolean) {
  // chọn màu nước mới => dùng chế độ "Màu chuẩn" để màu hiện ra đúng như đã chọn
  e.params = { ...e.params, [k]: value, ...(e.kind === "water" && k === "color" ? { exact: true } : {}) };
  applyTune(e);
}

/** Chỉnh một thuộc tính chung (metalness, clearcoat, sheen, transmission...) của vật liệu nước / nhựa / thủy tinh. */
export function setTuneOver(e: TuneEntry, k: string, value: number) {
  e.over = { ...e.over, [k]: value };
  applyTune(e);
}

/** Đổi vỏ giữa nhựa và thủy tinh (nước luôn là nước). */
export function setTuneKind(e: TuneEntry, kind: TuneKind) {
  if (e.baseKind === "water" || kind === "water" || kind === e.kind) return;
  e.kind = kind;
  e.params = { ...DEFAULT_PARAMS[kind], double: e.params.double !== false };
  e.over = {};
  applyTune(e);
}

export function applyTunePreset(e: TuneEntry, index: number) {
  const preset = TUNE_PRESETS[e.kind][index];
  if (!preset) return;
  // nước: chọn mẫu thì đưa các ô chỉnh màu mới về mặc định để mẫu hiện đúng như thiết kế
  // (mẫu có sẵn được tinh chỉnh tay theo công thức cũ nên đặt exact = false để giữ nguyên hình ảnh của mẫu)
  const reset: TuneParams = e.kind === "water" ? { hue: 0, sat: 1, light: 1, deepColor: "", scatterColor: "", exact: false } : {};
  e.params = { ...e.params, ...reset, ...preset.p };
  e.over = {};
  applyTune(e);
}

/** Mục "Màu nước" nhanh: đổi màu và độ nhạt / đậm nhưng giữ mọi thông số tinh chỉnh khác. */
export function setWaterQuick(e: TuneEntry, hex: string, factor: number) {
  e.params = { ...e.params, color: hex, exact: true };
  e.densityFactor = factor;
  applyTune(e);
}

export function resetTune(e: TuneEntry) {
  const m = e.mat;
  const s = e.snap;
  e.kind = e.baseKind;
  e.params = { ...e.baseParams };
  e.densityFactor = 1;
  e.over = {};
  m.color.copy(s.color);
  m.attenuationColor.copy(s.attColor);
  m.sheenColor.copy(s.sheenColor);
  m.attenuationDistance = s.attDist;
  m.thickness = s.thickness;
  m.ior = s.ior;
  m.specularIntensity = s.specular;
  m.roughness = s.roughness;
  m.clearcoat = s.clearcoat;
  m.clearcoatRoughness = s.clearcoatRoughness;
  m.sheen = s.sheen;
  m.sheenRoughness = s.sheenRoughness;
  m.transmission = s.transmission;
  m.dispersion = s.dispersion;
  m.opacity = s.opacity;
  m.transparent = s.transparent;
  m.side = s.side;
  m.metalness = s.metalness;
  m.userData.rvKind = s.kind;
  m.userData.rvChord = s.chord;
  m.userData.rvBlur = s.blur;
  if (e.baseKind === "water") {
    liquidApi()?.setLiquid?.(m, { chord: Number(s.chord) || 0, blur: Number(s.blur) || 0 });
  }
  for (const x of e.meshes) x.o.renderOrder = x.ro;
  e.sig = sigOf(m);
  m.needsUpdate = true;
}

/* ---------- THUỘC TÍNH CHUNG: mọi vật liệu đều chỉnh được (nước, nhựa, thủy tinh, nắp, nhãn) ---------- */

/** Thuộc tính chỉnh trực tiếp lên vật liệu Physical của nước / nhựa / thủy tinh. */
const OVER_ALL: FieldDef[] = [
  range("metalness", "Độ kim loại", "Thuộc tính chung", 0, 1, 0.01),
  range("clearcoat", "Lớp bóng (clearcoat)", "Thuộc tính chung", 0, 1, 0.01),
  range("clearcoatRoughness", "Nhám lớp bóng", "Thuộc tính chung", 0, 1, 0.01),
  range("sheen", "Sheen (bề mặt mềm)", "Thuộc tính chung", 0, 1, 0.01),
  range("transmission", "Độ trong (xuyên sáng)", "Thuộc tính chung", 0, 1, 0.01),
  range("dispersion", "Tán sắc", "Thuộc tính chung", 0, 5, 0.05),
  range("opacity", "Độ đục tổng", "Thuộc tính chung", 0.05, 1, 0.01),
];

/** Thuộc tính mà bảng riêng của loại vật liệu đã có sẵn (không lặp lại ở mục Thuộc tính chung). */
const OVER_COVERED: Record<TuneKind, string[]> = {
  plastic: ["clearcoat", "clearcoatRoughness", "sheen", "transmission", "opacity"],
  glass: ["dispersion"],
  water: ["clearcoat"], // ở nước, "Lớp mặt bóng" chính là clearcoat
};

/** Các thuộc tính chung còn thiếu ở bảng riêng của loại vật liệu này. */
export const extraOverFields = (kind: TuneKind): FieldDef[] => OVER_ALL.filter((f) => !OVER_COVERED[kind].includes(f.k));

export type PlainValues = Record<string, number | string | boolean>;
export type PlainInfo = { id: number; name: string; values: PlainValues };

type PlainMat = Mat & {
  roughness?: number;
  metalness?: number;
  opacity?: number;
  transparent?: boolean;
  side?: number;
  emissive?: Col;
  emissiveIntensity?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenColor?: Col;
  sheenRoughness?: number;
  specularIntensity?: number;
  ior?: number;
  thickness?: number;
  transmission?: number;
  dispersion?: number;
};

const isPhysical = (m: PlainMat) => typeof m.clearcoat === "number";
const phys = (p: TuneParams) => p.physical === true;

/** Ô chỉnh của vật liệu thường (nắp, nhãn...). Ô chỉ có ở vật liệu Physical sẽ tự ẩn với vật liệu cơ bản. */
export const PLAIN_FIELDS: FieldDef[] = [
  color("color", "Màu", "Màu và bề mặt"),
  range("roughness", "Độ nhám", "Màu và bề mặt", 0, 1, 0.005),
  range("metalness", "Độ kim loại", "Màu và bề mặt", 0, 1, 0.01),
  range("specularIntensity", "Cường độ phản chiếu", "Màu và bề mặt", 0, 1, 0.01, phys),
  range("clearcoat", "Lớp bóng (clearcoat)", "Màu và bề mặt", 0, 1, 0.01, phys),
  range("clearcoatRoughness", "Nhám lớp bóng", "Màu và bề mặt", 0, 1, 0.01, phys),
  range("sheen", "Sheen (bề mặt mềm)", "Màu và bề mặt", 0, 1, 0.01, phys),
  range("transmission", "Độ trong (xuyên sáng)", "Độ trong", 0, 1, 0.01, phys),
  range("ior", "IOR (chiết suất)", "Độ trong", 1, 2.4, 0.005, phys),
  range("dispersion", "Tán sắc", "Độ trong", 0, 5, 0.05, phys),
  range("opacity", "Độ đục tổng", "Độ trong", 0.05, 1, 0.01),
  check("double", "Hai mặt (vỏ mỏng, nhìn xuyên)", "Độ trong"),
  color("emissive", "Màu tự phát sáng", "Phát sáng"),
  range("emissiveIntensity", "Cường độ phát sáng", "Phát sáng", 0, 3, 0.01),
];

const hex6 = (c: Col | undefined, fallback: string) => (c ? `#${c.getHexString()}` : fallback);
const numOr = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Đọc thông số hiện tại của một vật liệu thường. */
export function readPlain(mat: Mat): PlainValues {
  const m = mat as PlainMat;
  const out: PlainValues = {
    physical: isPhysical(m),
    color: hex6(m.color, "#ffffff"),
    roughness: numOr(m.roughness, 0.5),
    metalness: numOr(m.metalness, 0),
    opacity: numOr(m.opacity, 1),
    double: m.side === DOUBLE,
    emissive: hex6(m.emissive, "#000000"),
    emissiveIntensity: numOr(m.emissiveIntensity, 1),
  };
  if (isPhysical(m)) {
    out.specularIntensity = numOr(m.specularIntensity, 1);
    out.clearcoat = numOr(m.clearcoat, 0);
    out.clearcoatRoughness = numOr(m.clearcoatRoughness, 0);
    out.sheen = numOr(m.sheen, 0);
    out.transmission = numOr(m.transmission, 0);
    out.ior = numOr(m.ior, 1.5);
    out.dispersion = numOr(m.dispersion, 0);
  }
  return out;
}

/** Ghi một thuộc tính lên vật liệu thường. Thuộc tính vật liệu không có thì bỏ qua. */
export function setPlain(mat: Mat, k: string, v: number | string | boolean) {
  const m = mat as PlainMat;
  if (k === "color" && typeof v === "string") m.color?.set(v);
  else if (k === "emissive" && typeof v === "string") m.emissive?.set(v);
  else if (k === "double" && typeof v === "boolean") {
    const side = v ? DOUBLE : FRONT;
    if (m.side !== side) {
      m.side = side;
      m.needsUpdate = true;
    }
  } else if (k === "opacity" && typeof v === "number") {
    m.opacity = v;
    const tr = v < 1;
    if (m.transparent !== tr) {
      m.transparent = tr;
      m.needsUpdate = true;
    }
  } else if (typeof v === "number" && typeof (m as unknown as Record<string, unknown>)[k] === "number") {
    const rec = m as unknown as Record<string, number>;
    const before = rec[k] ?? 0;
    rec[k] = v;
    // các thuộc tính bật / tắt phần đổ bóng (clearcoat, sheen, transmission, dispersion): qua mốc 0 thì biên dịch lại
    if (["clearcoat", "sheen", "transmission", "dispersion"].includes(k) && (before > 0) !== (v > 0)) m.needsUpdate = true;
  }
}

const PLAIN_KEYS = ["color", "roughness", "metalness", "specularIntensity", "clearcoat", "clearcoatRoughness", "sheen", "transmission", "ior", "dispersion", "opacity", "double", "emissive", "emissiveIntensity"];

/** Áp lại cả bộ thông số đã đọc từ readPlain (dùng khi nạp lại mẫu hoặc đặt lại). */
export function applyPlainValues(mat: Mat, values: PlainValues) {
  for (const k of PLAIN_KEYS) {
    const v = values[k];
    if (v !== undefined) setPlain(mat, k, v);
  }
}

/* ---------- xuất vật liệu ra GLB / config.json (admin) ---------- */

const rgbOf = (c: Col | undefined): Rgb => (c ? [c.r, c.g, c.b] : [1, 1, 1]);

/**
 * Chụp lại thông số của vật liệu đang hiển thị để ghi vào GLB.
 * Chỉ vật liệu có rvIndex (do tính năng nhập GLB đánh số) mới xuất được; còn lại trả về null.
 */
export function liveOf(mat: Mat): LiveMat | null {
  const idx = mat.userData?.rvIndex;
  if (typeof idx !== "number") return null;
  const m = mat as PlainMat;
  const physical: LivePhysical | null = isPhysical(m)
    ? {
        transmission: numOr(m.transmission, 0),
        thickness: numOr(m.thickness, 0),
        attenuationDistance: typeof m.attenuationDistance === "number" ? m.attenuationDistance : Infinity,
        attenuationColor: rgbOf(m.attenuationColor),
        ior: numOr(m.ior, 1.5),
        clearcoat: numOr(m.clearcoat, 0),
        clearcoatRoughness: numOr(m.clearcoatRoughness, 0),
        sheen: numOr(m.sheen, 0),
        sheenColor: rgbOf(m.sheenColor),
        sheenRoughness: numOr(m.sheenRoughness, 0.5),
        specularIntensity: numOr(m.specularIntensity, 1),
        dispersion: numOr(m.dispersion, 0),
      }
    : null;
  const extras: Record<string, number | string> = {};
  for (const k of ["rvKind", "rvChord", "rvBlur", "rvRef"]) {
    const v = mat.userData[k];
    if (typeof v === "number" || typeof v === "string") extras[k] = v;
  }
  return {
    index: idx,
    color: rgbOf(m.color),
    opacity: numOr(m.opacity, 1),
    roughness: numOr(m.roughness, 0.5),
    metalness: numOr(m.metalness, 0),
    emissive: m.emissive ? rgbOf(m.emissive) : [0, 0, 0],
    emissiveIntensity: numOr(m.emissiveIntensity, 1),
    doubleSided: m.side === DOUBLE,
    transparent: m.transparent === true,
    physical,
    extras,
  };
}

/** Phần "materials" của config.json: thông số của từng vật liệu nước / nhựa / thủy tinh (khớp theo tên + loại). */
export function configMaterials(entries: TuneEntry[]): { name: string; kind: TuneKind; params: TuneParams }[] {
  return entries.map((e) => ({ name: e.mat.name, kind: e.kind, params: { ...e.params } }));
}

const plainBase = new WeakMap<Mat, PlainValues>();

/** Ghi lại thông số gốc của vật liệu thường lúc mới nạp, để nút "Đặt lại" khôi phục đúng. */
export function snapshotPlain(mat: Mat) {
  if (!plainBase.has(mat)) plainBase.set(mat, readPlain(mat));
}

export function resetPlain(mat: Mat) {
  const base = plainBase.get(mat);
  if (base) applyPlainValues(mat, base);
}

/* ---------- ánh sáng môi trường (kính và nước ăn sáng rất mạnh theo hướng đèn) ---------- */

export type ToneName = "Neutral" | "ACES" | "AgX";
export type LightState = { gain: number; rotate: number; tone: ToneName };

export const TONE_LABEL: Record<ToneName, string> = { Neutral: "Trung thực", ACES: "Tương phản", AgX: "Mềm" };
// Mã của THREE.NeutralToneMapping / ACESFilmicToneMapping / AgXToneMapping
const TONE_ID: Record<ToneName, number> = { Neutral: 7, ACES: 4, AgX: 6 };

type LightScene = { environmentIntensity?: number; environmentRotation?: { y: number } };

/** Đổi cường độ, hướng xoay của ánh sáng môi trường và kiểu tone mapping. Ảnh PNG xuất ra dùng đúng thiết lập này. */
export function applyLight(v: Viewer, s: LightState) {
  const sc = v.scene as unknown as LightScene;
  sc.environmentIntensity = s.gain;
  if (sc.environmentRotation) sc.environmentRotation.y = (s.rotate * Math.PI) / 180;
  (v.renderer as unknown as { toneMapping: number }).toneMapping = TONE_ID[s.tone];
}

/* ---------- THƯ VIỆN VẬT LIỆU DO ADMIN CHỈNH SẴN (lưu trong Supabase) ---------- */

/** Nhóm hiển thị trong thư viện: "cap" là nắp, ba nhóm kia trùng với TuneKind. */
export type LibraryCategory = TuneKind | "cap";

/** Dữ liệu một mẫu nước / nhựa / thủy tinh trong thư viện. */
export type TunePresetData = { kind: TuneKind; params: TuneParams; densityFactor: number };

/** Chụp trạng thái hiện tại của một vật liệu để lưu thành mẫu. */
export function captureTune(e: TuneEntry): TunePresetData {
  return { kind: e.kind, params: { ...e.params }, densityFactor: e.densityFactor };
}

/** Hệ số nhân khoảng hấp thụ ↔ thanh "Nhạt ↔ Đậm" (0..1) của mục Màu nước. Ngược của densityFactor(). */
export function densityFromFactor(f: number): number {
  const hi = Math.log(2.5);
  const lo = Math.log(0.4);
  const t = (hi - Math.log(Math.max(0.4, Math.min(2.5, f)))) / (hi - lo);
  return Math.min(1, Math.max(0, t));
}

/**
 * Áp một mẫu của thư viện lên vật liệu. Trả về false nếu mẫu không hợp với vật liệu này
 * (ví dụ mẫu nước không áp được lên vỏ chai).
 * Mọi ô chỉnh được đặt lại về mặc định của loại rồi mới chồng thông số của mẫu,
 * nên mẫu luôn hiện đúng như lúc Admin lưu, dù trước đó người dùng đã chỉnh gì.
 */
export function applyLibraryTune(e: TuneEntry, category: TuneKind, raw: unknown): boolean {
  if (category === "water" ? e.baseKind !== "water" : e.baseKind === "water") return false;
  const d = (raw && typeof raw === "object" ? raw : {}) as { params?: unknown; densityFactor?: unknown };
  e.kind = category;
  e.over = {};
  const saved = cleanParams(d.params);
  e.params = { ...DEFAULT_PARAMS[category], ...saved };
  if (category === "water" && saved.exact === undefined) e.params.exact = false; // mẫu lưu từ bản cũ: giữ nguyên hình ảnh
  const f = typeof d.densityFactor === "number" && Number.isFinite(d.densityFactor) ? d.densityFactor : 1;
  e.densityFactor = Math.max(0.4, Math.min(2.5, f));
  applyTune(e);
  return true;
}

/* ----- Nắp: vật liệu thường (màu + độ nhám + kim loại + lớp bóng), không đi qua bảng "Vật liệu" ----- */

export type CapFinish = { color: string; roughness: number; metalness: number; clearcoat: number; clearcoatRoughness: number };

export const CAP_FINISH_FIELDS: { k: Exclude<keyof CapFinish, "color">; label: string; min: number; max: number; step: number }[] = [
  { k: "roughness", label: "Độ nhám", min: 0, max: 1, step: 0.01 },
  { k: "metalness", label: "Độ kim loại", min: 0, max: 1, step: 0.01 },
  { k: "clearcoat", label: "Lớp bóng (clearcoat)", min: 0, max: 1, step: 0.01 },
  { k: "clearcoatRoughness", label: "Nhám lớp bóng", min: 0, max: 1, step: 0.01 },
];

export const DEFAULT_CAP_FINISH: CapFinish = { color: "#111827", roughness: 0.4, metalness: 0, clearcoat: 0, clearcoatRoughness: 0.1 };

type CapMat = Mat & { roughness?: number; metalness?: number; clearcoat?: number; clearcoatRoughness?: number };

const unitNum = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

/** Đọc thông số hiện tại của nắp (vật liệu thật). */
export function readCapFinish(mat: Mat | undefined): CapFinish {
  const m = mat as CapMat | undefined;
  return {
    color: m?.color ? `#${m.color.getHexString()}` : DEFAULT_CAP_FINISH.color,
    roughness: unitNum(m?.roughness, DEFAULT_CAP_FINISH.roughness),
    metalness: unitNum(m?.metalness, DEFAULT_CAP_FINISH.metalness),
    clearcoat: unitNum(m?.clearcoat, 0),
    clearcoatRoughness: unitNum(m?.clearcoatRoughness, DEFAULT_CAP_FINISH.clearcoatRoughness),
  };
}

/** Làm sạch dữ liệu đọc từ thư viện (không tin kiểu dữ liệu từ server). */
export function cleanCapFinish(raw: unknown, base: CapFinish = DEFAULT_CAP_FINISH): CapFinish {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const color = typeof d.color === "string" && /^#[0-9a-fA-F]{6}$/.test(d.color) ? d.color : base.color;
  return {
    color,
    roughness: unitNum(d.roughness, base.roughness),
    metalness: unitNum(d.metalness, base.metalness),
    clearcoat: unitNum(d.clearcoat, base.clearcoat),
    clearcoatRoughness: unitNum(d.clearcoatRoughness, base.clearcoatRoughness),
  };
}

/** Áp thông số lên mọi vật liệu của nắp. Lớp bóng chỉ có ở vật liệu Physical nên chỉ đặt khi vật liệu có thuộc tính đó. */
export function applyCapFinish(mats: Mat[], ids: number[], f: CapFinish) {
  for (const id of ids) {
    const m = mats[id] as CapMat | undefined;
    if (!m) continue;
    m.color?.set(f.color);
    if (typeof m.roughness === "number") m.roughness = f.roughness;
    if (typeof m.metalness === "number") m.metalness = f.metalness;
    if (typeof m.clearcoat === "number") {
      const wasOn = m.clearcoat > 0;
      m.clearcoat = f.clearcoat;
      if (typeof m.clearcoatRoughness === "number") m.clearcoatRoughness = f.clearcoatRoughness;
      if (wasOn !== f.clearcoat > 0) m.needsUpdate = true;
    }
  }
}
