import type { ReactNode } from "react";

/** Template được dựng lại mỗi lần đổi trang, nên nội dung mới sẽ hiện dần lên. */
export default function EnglishTemplate({ children }: { children: ReactNode }) {
  return <div className="en-in">{children}</div>;
}
