import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chính sách bảo mật" };

const CONTACT_EMAIL = "nguyenanhvucvv@gmail.com";

const sections: [string, string][] = [
  ["Thông tin thu thập", "Địa chỉ email, tên hiển thị và thông tin cơ bản từ tài khoản Google (email, tên, ảnh đại diện) khi bạn chọn đăng nhập bằng Google; cùng nội dung bạn tự gửi lên trang và lịch sử đơn hàng, tải xuống."],
  ["Mục đích sử dụng", "Tạo và xác thực tài khoản, cung cấp các tính năng của trang, hỗ trợ người dùng và ngăn chặn lạm dụng."],
  ["Lưu trữ và chia sẻ", "Dữ liệu được lưu trên dịch vụ Supabase. Chúng tôi không bán dữ liệu của bạn. Dữ liệu chỉ được xử lý bởi các nhà cung cấp cần thiết để vận hành trang, hoặc khi pháp luật yêu cầu."],
  ["Quyền của bạn", "Bạn có thể yêu cầu xem, sửa hoặc xóa tài khoản và dữ liệu của mình qua email liên hệ bên dưới."],
];

export default function Page() {
  return (
    <article className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Chính sách bảo mật</h1>
      {sections.map(([title, body]) => (
        <section key={title} className="space-y-2">
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm leading-6 text-slate-600">{body}</p>
        </section>
      ))}
      <p className="text-sm">Liên hệ: {CONTACT_EMAIL}</p>
    </article>
  );
}
