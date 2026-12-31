import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "로테크 loatech | 로스트아크 스펙업 효율 계산",
  description: "장비 연마, 각인 슬롯, 재련, 마력 주입, 유물 각인서, 보석으로 오르는 전투력과 골드 효율을 비교하세요.",
  icons: { icon: "/favicon.svg" }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
