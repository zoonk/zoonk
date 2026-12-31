"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { type Talk as TalkView } from "./read-talk";
import { readTalkAction } from "./talk-actions";

const LOOK_AGAIN_MS = 20_000;

/** While someone is on their way, the page says who, without the student doing anything. */
export function useFreshTalk(first: TalkView): [TalkView, (talk: TalkView) => void] {
  const [talk, setTalk] = useState(first);
  const isWaiting = talk.asked !== null;

  const look = useEffectEvent(async () => {
    const { data } = await safeAsync(() => readTalkAction());

    if (data) {
      setTalk(data);
    }
  });

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = globalThis.setInterval(() => void look(), LOOK_AGAIN_MS);
    return () => globalThis.clearInterval(timer);
  }, [isWaiting]);

  return [talk, setTalk];
}
