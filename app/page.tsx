import type { Metadata } from "next";
import { cookies } from "next/headers";
import GrowthPlanner from "./growth/planner";
import { pageOf } from "./growth/tools";
import { JsonLd, siteData, toolData, trail } from "./json-ld";
import { homeText, homeTitle, pageMeta, pageTitle } from "./page-meta";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

type Props = { searchParams: Promise<Query> };

/** The calculator of this address, see next.config.ts. Every one is a page of its own to a search engine.
 *  A character is not: its address stands for the first page. */
async function opened({ searchParams }: Props) {
  const { name, tool } = await searchParams;
  return first(name) ? undefined : pageOf(first(tool));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await opened(props);
  return page ? pageMeta({ title: pageTitle(page.id), text: page.text, path: "/" + page.id, card: page.id })
    : pageMeta({ title: homeTitle, text: homeText, path: "/", card: "home" });
}

export default async function Home(props: Props) {
  const { name, tool, infusion } = await props.searchParams, page = await opened(props);
  const theme = (await cookies()).get("arkplan-theme")?.value;
  return <>
    {!first(name) && <JsonLd data={page ? [toolData("/" + page.id, page.name, page.text), trail([page.label, "/" + page.id])] : siteData} />}
    <GrowthPlanner link={{ name: first(name), tool: first(tool), infusion: first(infusion) }} night={theme === "dark"} />
  </>;
}
