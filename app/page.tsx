import { cookies } from "next/headers";
import GrowthPlanner from "./growth/planner";
import { readLook } from "./growth/look";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export default async function Home({ searchParams }: { searchParams: Promise<Query> }) {
  const { name, tool, look } = await searchParams;
  const theme = (await cookies()).get("arkplan-theme")?.value;
  return <GrowthPlanner link={{ name: first(name), tool: first(tool) }} night={theme ? theme === "dark" : undefined} preview={readLook(first(look))} />;
}
