import { pageOf } from "./growth/tools";
import { site } from "./site";

/** Where an address that is no longer used has moved to. The site answers under one name, and a calculator has its own path
 *  since 2027-01-02, before that it was "/?tool=refine". A link with a character stays as it is. */
export function movedTo(address: string) {
  const url = new URL(address), home = new URL(site), moved = url.hostname === "www." + home.hostname;
  // A page opened under the old name still asks for its prices there.
  if (url.pathname.startsWith("/api/")) return;
  const page = url.pathname === "/" && !url.searchParams.get("name")?.trim() && pageOf(url.searchParams.get("tool") ?? "");
  if (!moved && !page) return;
  if (page) {
    url.pathname = "/" + page.id;
    for (const old of ["tool", "name", "look", "infusion"]) url.searchParams.delete(old);
  }
  return (moved ? home.origin : url.origin) + url.pathname + url.search;
}
