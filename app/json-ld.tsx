import { site } from "./site";

const owner = { "@type": "Organization", "@id": site + "/#owner", name: "로테크", url: site + "/", logo: site + "/apple-touch-icon.png" };

/** Tells a search engine what a page is, in the words of schema.org. Only what the page itself shows belongs here. */
export function JsonLd({ data }: { data: object[] }) {
  const text = JSON.stringify({ "@context": "https://schema.org", "@graph": data }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: text }} />;
}

export const siteData = [{ "@type": "WebSite", "@id": site + "/#site", name: "로테크", alternateName: ["loatech", "loatech.net"], url: site + "/", inLanguage: "ko", publisher: { "@id": owner["@id"] } }, owner];

export const toolData = (path: string, name: string, text: string) => ({ "@type": "WebApplication", name, description: text, url: site + path, inLanguage: "ko",
  applicationCategory: "GameApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: 0, priceCurrency: "KRW" }, publisher: owner });

/** Where a page stands, from the first page down. */
export const trail = (...steps: [name: string, path: string][]) => ({ "@type": "BreadcrumbList",
  itemListElement: [["로테크", "/"] as const, ...steps].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: site + path })) });
