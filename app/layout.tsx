import type { ReactNode } from "react";
import "./globals.css";
export const metadata={title:"YTB Manager · Social Analytics",description:"Quản lý và phân tích YouTube, TikTok và Facebook"};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="vi"><body>{children}</body></html>;}
