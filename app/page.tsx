import { cookies } from "next/headers";
import GrowthPlanner from "./growth/planner";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export default async function Home({ searchParams }: { searchParams: Promise<Query> }) {
  const { name, tool, infusion } = await searchParams;
  const theme = (await cookies()).get("arkplan-theme")?.value;
  return <GrowthPlanner link={{ name: first(name), tool: first(tool), infusion: first(infusion) }} night={theme === "dark"} />;
}
