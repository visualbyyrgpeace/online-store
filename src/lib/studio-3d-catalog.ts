/**
 * DANH MỤC CHAI CỦA 3D STUDIO: nơi duy nhất cần sửa khi thêm / bớt loại chai.
 *
 * Cách nhanh: đăng nhập admin, vào 3D Studio > tab Chai > "Nhập chai mới", chỉnh vật liệu rồi bấm
 * "Xuất gói chai (.zip)". Giải nén gói vào dự án và dán mục trong HUONG-DAN.txt vào STUDIO_MODELS.
 *
 * Thêm một loại chai mới (làm tay):
 *   1) Tạo thư mục public/3d-studio/models/<id>/ rồi chép vào đó model.glb và config.json
 *      (xuất từ Material Studio). Tùy chọn: thumb.png (ảnh nhỏ vuông), uv.svg (khung UV) và env.exr.
 *   2) Thêm một mục vào STUDIO_MODELS bên dưới.
 */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ROOT = `${BASE}/3d-studio/models`;

export type StudioModel = {
  id: string;
  name: string;
  description: string;
  glb: string;
  config: string;
  /** Ảnh xem trước trong danh sách chọn (không bắt buộc). */
  thumb?: string;
  /** Khung UV (SVG) đi kèm gói chai: hiện đè lên khung căn nhãn để canh ảnh (không bắt buộc). */
  uv?: string;
  /** HDRI riêng của mẫu (không bắt buộc; mặc định dùng DEFAULT_HDRI). */
  hdri?: { url: string; type: "exr" | "hdr" };
  /** Tên mesh (hoặc nhóm cha) của nhãn và nắp trong tệp GLB. */
  labelMesh: string;
  capMesh: string;
};

/** HDRI mặc định cho mọi mẫu (bản 2K rút gọn từ buikslotermeerplein_4k.exr). */
export const DEFAULT_HDRI: NonNullable<StudioModel["hdri"]> = { url: `${BASE}/3d-studio/hdri/studio.exr`, type: "exr" };

const folder = (id: string) => `${ROOT}/${id}`;

export const STUDIO_MODELS: StudioModel[] = [
  {
    id: "chai-nuoc",
    name: "Chai nước",
    description: "Chai nước trong, có nhãn và nắp.",
    glb: `${folder("chai-nuoc")}/model.glb`,
    config: `${folder("chai-nuoc")}/config.json`,
    labelMesh: "nhan",
    capMesh: "nap",
  },
  {
    id: "lon-180ml",
    name: "Lon 180ml",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-180ml")}/model.glb`,
    config: `${folder("lon-180ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-250ml",
    name: "Lon 250ml",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-250ml")}/model.glb`,
    config: `${folder("lon-250ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-250ml-short",
    name: "Lon 250ml lùn",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-250ml-short")}/model.glb`,
    config: `${folder("lon-250ml-short")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-330ml",
    name: "Lon 330ml",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-330ml")}/model.glb`,
    config: `${folder("lon-330ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-330ml-sleek",
    name: "Lon 330ml Sleek",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-330ml-sleek")}/model.glb`,
    config: `${folder("lon-330ml-sleek")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-500ml",
    name: "Lon 500ml",
    description: "Lon nhôm, thay được nhãn.",
    glb: `${folder("lon-500ml")}/model.glb`,
    config: `${folder("lon-500ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "320ml-pet",
    name: "320ml PET",
    description: "Chai PET 320ml.",
    glb: `${folder("320ml-pet")}/model.glb`,
    config: `${folder("320ml-pet")}/config.json`,
    thumb: `${folder("320ml-pet")}/thumb.png`,
    labelMesh: "label",
    capMesh: "lid",
  },
];

/** Màu thương hiệu và tên hiển thị của trang. */
export const STUDIO_BRAND = {
  title: "3D Studio",
  tagline: "Chọn chai, đổi màu, thay nhãn rồi tải ảnh PNG.",
};
