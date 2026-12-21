"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@/hooks/use-query";
import { isCalendarAdmin } from "@/services/calendar-service";
import { Byline } from "@/components/byline";
import { ChatIcon } from "@/components/forum/forum-icons";
import { BookIcon, CalendarDaysIcon, ClipboardIcon, CubeIcon, FilmIcon, FolderIcon, FontIcon, FrameIcon, PromptIcon, PushPinIcon, QrIcon } from "@/components/utilities/tool-icons";
import { SITE_NAME } from "@/lib/site-config";

const UTILITY_LINKS = [
  { href: "/utilities/qr/", label: "Tạo mã QR", Icon: QrIcon },
  { href: "/utilities/prompts/", label: "Thư viện prompt", Icon: PromptIcon },
  { href: "/utilities/video-to-gif/", label: "Video thành GIF", Icon: FilmIcon },
  { href: "/utilities/add-frame/", label: "Add frame", Icon: FrameIcon },
  { href: "/utilities/folders/", label: "Quản lý thư mục", Icon: FolderIcon },
  { href: "/utilities/jobs/", label: "Quản lý Job", Icon: ClipboardIcon },
  { href: "/utilities/viet-font/", label: "Việt hóa font", Icon: FontIcon },
  { href: "/utilities/calendar/", label: "Lịch", Icon: CalendarDaysIcon },
  { href: "/utilities/3d-studio/", label: "3D Studio", Icon: CubeIcon },
  { href: "/utilities/pins/", label: "Ghim trang web", Icon: PushPinIcon },
];

// Chỉ hiện cho admin (user thường không thấy trong menu).
const ADMIN_UTILITY_LINKS = [{ href: "/utilities/english/", label: "Học tiếng Anh", Icon: BookIcon }];

export function LogoMark() {
  return (
    <Image src="/logo.svg" alt="" width={32} height={32} priority className="h-8 w-8 rounded-lg" />
  );
}

export function Header() {
  const { user, loading } = useAuth();
  const admin = useQuery<boolean>(`english-admin:${user?.id ?? "anon"}`, () => (user ? isCalendarAdmin() : Promise.resolve(false)));
  const utilityLinks = admin.status === "success" && admin.data ? [...UTILITY_LINKS, ...ADMIN_UTILITY_LINKS] : UTILITY_LINKS;
  const menuRef = useRef<HTMLDetailsElement>(null);
  // Điện thoại: chạm ra ngoài thì đóng menu Tiện ích.
  useEffect(() => {
    const close = (event: PointerEvent) => {
      const menu = menuRef.current;
      if (menu?.open && window.matchMedia("(max-width: 639px)").matches && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        <Link href="/" aria-label="Trang chủ" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <LogoMark />
          <span className="text-[17px] font-semibold tracking-tight max-[389px]:sr-only">{SITE_NAME}</span>
        </Link>
        <nav className="flex items-center gap-0.5 whitespace-nowrap text-sm font-medium sm:gap-2">
          <Link href="/products/" className="rounded-lg px-2 py-2 text-slate-700 transition hover:bg-slate-100 max-[359px]:hidden sm:px-3.5">
            Tài nguyên
          </Link>
          <Link
            href="/forum/"
            aria-label="Giangho Forum"
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-slate-700 sm:px-3.5 transition hover:bg-slate-100"
          >
            <ChatIcon className="h-[18px] w-[18px]" />
            <span className="hidden sm:inline">Giangho Forum</span>
          </Link>
          <details ref={menuRef} className="group sm:relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg px-2 py-2 sm:gap-1.5 sm:px-3.5 text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 [&::-webkit-details-marker]:hidden">
              Tiện ích
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 transition-transform group-open:rotate-180"><path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg max-sm:inset-x-3 max-sm:grid max-sm:max-h-[calc(100dvh-4.5rem)] max-sm:w-auto max-sm:grid-cols-2 max-sm:gap-1 max-sm:overflow-y-auto max-sm:whitespace-normal">
              <Link
                href="/products/"
                onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); }}
                className="col-span-2 rounded-xl px-3 py-2.5 text-slate-700 hover:bg-slate-100 min-[360px]:hidden"
              >
                Tài nguyên
              </Link>
              {utilityLinks.map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-100"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </details>
          {!loading &&
            (user ? (
              <Link href="/account/" aria-label="Tài khoản" className="rounded-lg bg-black px-2 py-2 text-white transition hover:bg-slate-700 sm:px-3.5">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5 sm:hidden"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></svg>
                <span className="hidden sm:inline">Tài khoản</span>
              </Link>
            ) : (
              <>
                <Link href="/login/" className="rounded-lg px-2 py-2 sm:px-3.5 text-slate-700 transition hover:bg-slate-100">
                  Đăng nhập
                </Link>
                <Link href="/register/" className="hidden rounded-lg bg-black px-3.5 py-2 text-white transition hover:bg-slate-700 sm:inline-flex">
                  Đăng ký
                </Link>
              </>
            ))}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 py-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row">
        <Byline />
        <Link href="/products/" className="text-sm text-slate-500 hover:text-black">
          Tài nguyên
        </Link>
      </div>
    </footer>
  );
}
