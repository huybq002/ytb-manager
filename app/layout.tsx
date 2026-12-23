import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "YTB Manager" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
