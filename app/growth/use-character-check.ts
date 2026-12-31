import { useCallback, useEffect, useRef, useState } from "react";
import { isName, isUnfinished } from "@/lib/growth/character-name";
import type { Snapshot } from "@/lib/growth/types";

/** How long typing has to pause before the name is looked up. */
const pause = 250;
/** Half a name often belongs to nobody. That is said only after a longer pause, not in the middle of typing. */
const patience = 1200;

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
  if (!isName(name)) {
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

export function useCharacterCheck(name: string) {
  const [check, setCheck] = useState<Check>();
  // The name whose error may be shown: the reader left the field, pressed search or stopped typing for long enough.
  const [asked, setAsked] = useState("");
  const active = useRef<Request | null>(null);

  // Blur, idle typing and form submission can all fire for the same name.
  const read = useCallback(async (submit = false) => {
    if (!name) return;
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
  }, [name]);

  const verify = useCallback((submit = false) => {
    setAsked(name);
    return read(submit);
  }, [name, read]);

  if (check && check.name !== name) setCheck(undefined);

  // A Korean keyboard holds the last syllable open until the field is left, so waiting for it to close would wait forever.
  useEffect(() => {
    const timers = isUnfinished(name) ? [] : [setTimeout(() => void read(), pause), setTimeout(() => setAsked(name), patience)];
    return () => {
      timers.forEach(clearTimeout);
      if (active.current?.name === name) {
        active.current.controller.abort();
        active.current = null;
      }
    };
  }, [name, read]);

  const shown: Check | undefined = check?.name !== name ? undefined
    : check.status === "error" && asked !== name ? { name, status: "checking" } : check;
  return { check: shown, verify };
}
