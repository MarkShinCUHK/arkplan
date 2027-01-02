import type { Metadata } from "next";
import { adAccount, site } from "./site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: "로테크 loatech | 로스트아크 스펙업 효율 계산",
  description: "장비 연마, 각인 슬롯, 재련, 마력 주입, 유물 각인서, 보석으로 오르는 전투력과 골드 효율을 비교하세요.",
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  other: { "google-adsense-account": adAccount }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        {/* Asta Sans (42dot, SIL OFL 1.1). Google serves it in small parts, so a page loads only the letters it shows. */}
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- this layout is around every page */}
        <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Asta+Sans:wght@300..800&display=swap" />
        {children}
      </body>
    </html>
  );
}
