import type { Metadata, Viewport } from "next";
import { Inter, Noto_Naskh_Arabic, Noto_Sans_KR } from "next/font/google";
import { SITE_URL } from "@/lib/brand";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const notoKr = Noto_Sans_KR({
  variable: "--font-noto-kr",
  weight: ["400", "500", "600"],
  preload: false,
  display: "swap",
});
const notoArabic = Noto_Naskh_Arabic({
  variable: "--font-noto-arabic",
  weight: ["400", "600"],
  subsets: ["arabic"],
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "KDA Management System", template: "%s · KDA" },
  description: "Admin system for Darul-Arqam Islamic School & Culture Center.",
  robots: { index: false, follow: false },
  // Absolute URLs for Open Graph images: always the production address.
  metadataBase: new URL(SITE_URL),
  applicationName: "KDA Management System",
  openGraph: { siteName: "Darul-Arqam Islamic School & Culture Center", locale: "en_US" },
};

export const viewport: Viewport = {
  themeColor: "#0f2536",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoKr.variable} ${notoArabic.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
