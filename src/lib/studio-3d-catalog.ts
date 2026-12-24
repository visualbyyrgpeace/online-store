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

/**
 * HDRI mặc định cho mọi mẫu: bản 1K (1024x512, ~1.8MB) rút gọn từ studio.exr 2K (7MB).
 * Ánh sáng môi trường chỉ cần độ phân giải thấp (viewer tự lọc thành PMREM), nên nhẹ hơn ~4 lần mà nhìn gần như y hệt.
 * Muốn quay lại bản 2K: đổi tên tệp thành studio.exr.
 */
export const DEFAULT_HDRI: NonNullable<StudioModel["hdri"]> = { url: `${BASE}/3d-studio/hdri/studio-1k.exr`, type: "exr" };

const folder = (id: string) => `${ROOT}/${id}`;

export const STUDIO_MODELS: StudioModel[] = [
  {
    id: "lon-180ml",
    name: "180ml Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-180ml")}/model.glb`,
    config: `${folder("lon-180ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-250ml",
    name: "250ml Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-250ml")}/model.glb`,
    config: `${folder("lon-250ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-250ml-short",
    name: "250ml Short Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-250ml-short")}/model.glb`,
    config: `${folder("lon-250ml-short")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-330ml",
    name: "330ml Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-330ml")}/model.glb`,
    config: `${folder("lon-330ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-330ml-sleek",
    name: "330ml Sleek Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-330ml-sleek")}/model.glb`,
    config: `${folder("lon-330ml-sleek")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "lon-500ml",
    name: "500ml Can",
    description: "Aluminum can with replaceable label.",
    glb: `${folder("lon-500ml")}/model.glb`,
    config: `${folder("lon-500ml")}/config.json`,
    labelMesh: "label",
    // lon không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
  {
    id: "320ml-pet",
    name: "320ml PET Bottle",
    description: "320ml PET bottle.",
    glb: `${folder("320ml-pet")}/model.glb`,
    config: `${folder("320ml-pet")}/config.json`,
    thumb: `${folder("320ml-pet")}/thumb.png`,
    labelMesh: "label",
    capMesh: "lid",
  },
  {
    id: "500ml-pet-bottle",
    name: "500ml PET Bottle",
    description: "500ml PET bottle.",
    glb: `${folder("500ml-pet-bottle")}/model.glb`,
    config: `${folder("500ml-pet-bottle")}/config.json`,
    thumb: `${folder("500ml-pet-bottle")}/thumb.png`,
    labelMesh: "label",
    capMesh: "lid",
  },
  {
    id: "500ml-pet-04",
    name: "500ml PP Bottle",
    description: "500ml PP bottle.",
    glb: `${folder("500ml-pet-04")}/model.glb`,
    config: `${folder("500ml-pet-04")}/config.json`,
    thumb: `${folder("500ml-pet-04")}/thumb.png`,
    labelMesh: "label",
    // chai này không có nắp riêng: tên này không khớp mesh nào nên mục Nắp tự ẩn
    capMesh: "nap",
  },
];

/** Màu thương hiệu và tên hiển thị của trang. */
export const STUDIO_BRAND = {
  title: "3D Studio",
  tagline: "Chọn chai, đổi màu, thay nhãn rồi tải ảnh PNG.",
};

/**
 * GIAN HÀNG 3D có sẵn trên web (không bắt buộc; người dùng vẫn mở được tệp .glb từ máy).
 * Thêm gian hàng: chép tệp vào public/3d-studio/booths/<id>.glb rồi thêm một dòng, ví dụ:
 *   { id: "gian-hang-03", name: "Gian hàng 03", glb: `${BASE}/3d-studio/booths/gian-hang-03.glb` },
 * Vật thể có tên kết thúc bằng "label" (Tu3-label, Tu4-label...) sẽ bấm được để thay nhãn.
 */
export const STUDIO_BOOTHS: { id: string; name: string; glb: string }[] = [];
