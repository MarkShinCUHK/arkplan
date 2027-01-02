import type { NextConfig } from "next";
import { toolPages } from "./app/growth/tools";

const nextConfig: NextConfig = {
  // A calculator has its own address but is the first page inside. As a page of its own the framework would start the planner
  // anew on every step back, without the character and what was typed.
  async rewrites() {
    return toolPages.map(({ id }) => ({ source: "/" + id, destination: "/?tool=" + id }));
  }
};

export default nextConfig;
