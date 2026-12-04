import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRightIcon, CubeIcon, FilmIcon, FrameIcon, QrIcon } from "@/components/utilities/tool-icons";

const TOOLS = [
  { href: "/utilities/video-to-gif/", name: "Video thành GIF", Icon: FilmIcon },
  { href: "/utilities/qr/", name: "Tạo mã QR", Icon: QrIcon },
  { href: "/utilities/add-frame/", name: "Add frame", Icon: FrameIcon },
  { href: "/utilities/3d-studio/", name: "3D Studio", Icon: CubeIcon },
];

// Ô trôi nhẹ lên xuống liên tục; delay âm để bốn ô không trôi cùng nhịp.
// Người dùng bật "giảm chuyển động" sẽ tự tắt (xem globals.css).
const FLOAT_CSS = `
@keyframes hero-float {
  from { transform: translateY(0); }
  to { transform: translateY(-8px); }
}
.hero-float {
  animation: hero-float 4s ease-in-out infinite alternate;
  animation-delay: calc(var(--i, 0) * -1.3s);
}
`;

/** Bốn tiện ích nổi bật (trắng đen), bấm vào để mở thẳng tiện ích. */
export function HeroShowcase() {
  return (
    <div className="mx-auto grid w-full max-w-sm grid-cols-2 gap-4 pb-8" role="group" aria-label="Tiện ích nổi bật">
      <style>{FLOAT_CSS}</style>
      {TOOLS.map(({ href, name, Icon }, i) => (
        // Lớp ngoài: chỉ để lệch cột phải xuống. Lớp giữa: trôi nhẹ. Thẻ trong: hiện lần lượt + nhấc lên khi rê chuột.
        <div key={href} className={i % 2 === 1 ? "translate-y-8" : ""} style={{ "--i": i } as CSSProperties}>
          <div className="hero-float">
            <Link
              href={href}
              aria-label={name}
              style={{ "--i": i } as CSSProperties}
              className="stagger-item group flex aspect-square flex-col justify-between rounded-2xl border border-neutral-300 bg-white p-4 text-black shadow-md transition duration-300 hover:-translate-y-1.5 hover:border-black hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            >
              <span className="flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-black text-white transition duration-300 group-hover:-rotate-6 group-hover:scale-110">
                  <Icon className="h-6 w-6" />
                </span>
                <ArrowRightIcon className="h-4 w-4 -translate-x-1 translate-y-1 -rotate-45 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
              </span>
              <span className="block text-sm font-semibold leading-tight sm:text-base">{name}</span>
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
