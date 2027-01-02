import type { Metadata } from "next";
import { homeText, homeTitle } from "./page-meta";
import { adAccount, googleProof, naverProof, site } from "./site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: homeTitle,
  description: homeText,
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  verification: { google: googleProof, other: { "naver-site-verification": naverProof } },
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
