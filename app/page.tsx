import type { Metadata } from "next";
import { cookies } from "next/headers";
import GrowthPlanner from "./growth/planner";
import { toolList } from "./growth/tools";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

type Props = { searchParams: Promise<Query> };

/** Every calculator is a page of its own to a search engine. A character is not: its address stands for the first page. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { name, tool } = await searchParams, open = first(name) ? undefined : toolList.find(x => x.id === first(tool));
  return open ? { title: open.label + " 계산기 | 로테크 loatech", description: "로스트아크 " + open.label + ". " + open.desc + " 공식 거래소 시세로 계산합니다.", alternates: { canonical: "/?tool=" + open.id } }
    : { alternates: { canonical: "/" } };
}

export default async function Home({ searchParams }: Props) {
  const { name, tool, infusion } = await searchParams;
  const theme = (await cookies()).get("arkplan-theme")?.value;
  return <GrowthPlanner link={{ name: first(name), tool: first(tool), infusion: first(infusion) }} night={theme === "dark"} />;
}
