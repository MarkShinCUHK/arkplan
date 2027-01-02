import type { MetadataRoute } from "next";
import { toolList } from "./growth/tools";
import { guidePath, topics } from "./guide/topics";
import { site } from "./site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...toolList.map(x => "/?tool=" + x.id), ...topics.map(guidePath), "/privacy"].map(path => ({ url: site + path }));
}
