import type { Metadata } from "next";
import { pageOf } from "./growth/tools";

const name = "로테크";
export const homeTitle = "로테크 loatech | 로아 스펙업 효율 계산기";
export const homeText = "로스트아크 캐릭터 이름을 넣으면 재련, 각인, 보석, 마력 주입 가운데 골드당 전투력이 많이 오르는 순서를 보여 드립니다.";

/** The title of a calculator, or of the first page. */
export function pageTitle(tool?: string) {
  const page = tool && pageOf(tool);
  return page ? page.name + ": " + page.about + " | " + name : homeTitle;
}

/** Everything a search engine and a messenger read about a page. `card` names a picture in public/share. */
export function pageMeta({ title, text, path, card }: { title: string; text: string; path: string; card: string }): Metadata {
  const image = { url: "/share/" + card + ".png", width: 1200, height: 630, alt: title };
  return {
    title, description: text, alternates: { canonical: path },
    openGraph: { title, description: text, url: path, siteName: name, locale: "ko_KR", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description: text, images: [image] }
  };
}
