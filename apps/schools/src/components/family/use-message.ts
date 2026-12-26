"use client";

import { type MessageAddress, askMessage } from "@/lib/message-requests";
import { type openMessage } from "@zoonk/core/schools/messages/open-message";
import { type SeenMessage, type seeMessage } from "@zoonk/core/schools/messages/see-message";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

export type OpenedMessage =
  | { message: SeenMessage; status: "ready" }
  | { status: "failed" | "linkEnded" | "loading" | "notFound" };

/** What a person does to a page, and a machine that fetches it doesn't. */
const TOUCHES = ["keydown", "pointerdown", "wheel"] as const;

/** Reads the message an address opens, and says it was opened once somebody touches the page. */
export function useMessage(address: MessageAddress, initial?: SeenMessage) {
  const [opened, setOpened] = useState<OpenedMessage>(
    initial ? { message: initial, status: "ready" } : { status: "loading" },
  );

  const isTouched = useRef(false);
  const { deliveryId, link } = address;

  const read = useCallback(async () => {
    const answer = await askMessage<typeof seeMessage>("seeMessage", { deliveryId, link });

    if (answer?.status === "ready") {
      setOpened({ message: answer.data, status: "ready" });
    } else if (answer) {
      setOpened({ status: answer.status === "linkEnded" ? "linkEnded" : "notFound" });
    } else {
      setOpened((earlier) => (earlier.status === "ready" ? earlier : { status: "failed" }));
    }
  }, [deliveryId, link]);

  const readFirst = useEffectEvent(() => void read());

  useEffect(() => {
    if (!initial) {
      // oxlint-disable-next-line react/set-state-in-effect -- Only the browser has a link's fragment.
      readFirst();
    }
  }, [initial]);

  const isReady = opened.status === "ready";

  const touch = useEffectEvent(() => {
    if (!isTouched.current) {
      isTouched.current = true;
      void askMessage<typeof openMessage>("openMessage", { deliveryId, link });
    }
  });

  useEffect(() => {
    if (!isReady) {
      return;
    }

    const left = new AbortController();

    TOUCHES.forEach((name) =>
      globalThis.addEventListener(name, touch, { passive: true, signal: left.signal }),
    );

    return () => left.abort();
  }, [isReady]);

  return { opened, read };
}
