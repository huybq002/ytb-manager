import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "YTB Manager" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <nav>
          <a href="/upload">Đăng video</a>
          <a href="/">Tìm video đột phá</a>
        </nav>
        {children}
      </body>
    </html>
  );
}
