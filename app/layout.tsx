import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import "./themes.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import BootstrapClient from "./components/BootstrapClient";
import ContextualChatbot from "./components/ContextualChatbot";
import { ToastProvider } from "./components/ToastProvider";
import CookieConsentManager from "./components/CookieConsentManager";
import PolicyLinks from "./components/PolicyLinks";
import { getCookieConsentBootstrap } from "@/lib/privacy-policies";

const ibmPlexThai = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "thai"],
  variable: "--font-plex-thai",
});

export const metadata: Metadata = {
  title: "ระบบสั่งน้ำดื่ม - สวัสดิการสำนักวิทยาการสารสนเทศ",
  description: "สวัสดิการสำนักวิทยาการสารสนเทศ สำนักงานศาลปกครอง",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const consentBootstrap = await getCookieConsentBootstrap();

  return (
    <html
      lang="th"
      data-cookie-consent-version={consentBootstrap.currentVersion}
      data-cookie-consent-floor={consentBootstrap.consentFloorVersion}
    >
      <body className={ibmPlexThai.className}>
        <ToastProvider>
          {children}
          <PolicyLinks />
          <CookieConsentManager
            currentVersion={consentBootstrap.currentVersion}
            consentFloorVersion={consentBootstrap.consentFloorVersion}
          />
        </ToastProvider>
        <ContextualChatbot />
        <BootstrapClient />
      </body>
    </html>
  );
}
