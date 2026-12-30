import { useSyncExternalStore } from "react";
import type { Profile } from "@/lib/growth/types";

/** Characters looked up in this browser. Names stay here and are never sent anywhere. */
export type Seen = { name: string; job: string; power: number; at: number; pinned?: boolean };

const key = "arkplan-recent-v1", most = 8;
const none: Seen[] = [];
const listeners = new Set<() => void>();
let cache: Seen[] | undefined;

function read() {
  if (cache) return cache;
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    cache = Array.isArray(kept) ? kept.filter((x): x is Seen =>
      typeof x?.name === "string" && typeof x.job === "string" && Number.isFinite(x.power) && Number.isFinite(x.at)) : none;
  } catch { cache = none; }
  return cache;
}

function write(next: Seen[]) {
  // Pinned ones never fall off the end.
  cache = [...next.filter(x => x.pinned), ...next.filter(x => !x.pinned)].slice(0, most);
  try { localStorage.setItem(key, JSON.stringify(cache)); } catch { /* Kept for this page only. */ }
  listeners.forEach(call => call());
}

export function remember(p: Profile) {
  const old = read().find(x => x.name === p.name);
  write([{ name: p.name, job: p.job, power: p.power, at: Date.now(), pinned: old?.pinned }, ...read().filter(x => x.name !== p.name)]);
}
export const forget = (name: string) => write(read().filter(x => x.name !== name));
export const togglePin = (name: string) => write(read().map(x => x.name === name ? { ...x, pinned: !x.pinned } : x));

function subscribe(call: () => void) {
  listeners.add(call);
  return () => { listeners.delete(call); };
}
export const useRecent = () => useSyncExternalStore(subscribe, read, () => none);
