import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import "./themes.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import BootstrapClient from "./components/BootstrapClient";
import ContextualChatbot from "./components/ContextualChatbot";
import { ToastProvider } from "./components/ToastProvider";

const ibmPlexThai = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "thai"],
  variable: "--font-plex-thai",
});

export const metadata: Metadata = {
  title: "ระบบสั่งน้ำดื่ม - สวัสดิการสำนักวิทยาการสารสนเทศ",
  description: "สวัสดิการสำนักวิทยาการสารสนเทศ สำนักงานศาลปกครอง",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className={ibmPlexThai.className}>
        <ToastProvider>
          {children}
        </ToastProvider>
        <ContextualChatbot />
        <BootstrapClient />
      </body>
    </html>
  );
}
