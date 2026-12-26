import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "@/lib/growth/types";

type Check =
  | { name: string; status: "checking" }
  | { name: string; status: "ready"; data: Snapshot }
  | { name: string; status: "error"; message: string };

type Request = {
  name: string;
  controller: AbortController;
  result: Promise<Check>;
  expires: number;
};

async function readCharacter(name: string, signal: AbortSignal): Promise<Check> {
  if (!/^[가-힣A-Za-z0-9]{2,24}$/.test(name)) {
    return { name, status: "error", message: "올바른 캐릭터명을 입력해 주세요." };
  }
  try {
    const res = await fetch("/api/growth?name=" + encodeURIComponent(name), { signal });
    const data = await res.json() as Snapshot | { error: string };
    if ("error" in data) return { name, status: "error", message: data.error || "캐릭터를 찾지 못했습니다." };
    if (!res.ok || !data.profile?.power || !data.market) throw new Error();
    return { name, status: "ready", data };
  } catch {
    return { name, status: "error", message: "전투정보실에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

export function useCharacterCheck(name: string, composing: boolean) {
  const [check, setCheck] = useState<Check>();
  const active = useRef<Request | null>(null);

  // Blur, idle typing and form submission can all fire for the same name.
  const verify = useCallback(async (submit = false) => {
    if (!name || composing) return;
    const prev = active.current;
    if (prev?.name === name && (!submit || prev.expires > Date.now())) return prev.result;
    prev?.controller.abort();
    const controller = new AbortController();
    const request = {
      name, controller, result: readCharacter(name, controller.signal), expires: Infinity
    };
    active.current = request;
    setCheck({ name, status: "checking" });
    const result = await request.result;
    if (controller.signal.aborted) return;
    request.expires = result.status === "ready" ? Date.now() + 60_000 : 0;
    setCheck(result);
    return result;
  }, [name, composing]);

  if (check && (check.name !== name || composing)) setCheck(undefined);

  useEffect(() => {
    if (!name || composing) return;
    const timer = setTimeout(() => void verify(), 650);
    return () => {
      clearTimeout(timer);
      if (active.current?.name === name) {
        active.current.controller.abort();
        active.current = null;
      }
    };
  }, [name, composing, verify]);

  return { check: !composing && check?.name === name ? check : undefined, verify };
}
