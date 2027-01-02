import type { MetadataRoute } from "next";
import { toolPages } from "./growth/tools";
import { guidePath, topics } from "./guide/topics";
import { site } from "./site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...toolPages.map(x => "/" + x.id), ...topics.map(guidePath), "/privacy"].map(path => ({ url: site + path }));
}
