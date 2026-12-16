"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { type TestPressed } from "./test-offer";

/**
 * The page's read opens the first visit. A question React kept hidden may have moved on elsewhere:
 * read it again before accepting an answer, and keep a press only if it still fits that screen.
 */
export function useTestVisit<Read>({
  keeps,
  markOpened,
  onFirstOpen,
  onRead,
  read,
  ready,
}: {
  /** Whether the screen on show is the one this read would open. */
  keeps: (data: Read) => boolean;
  markOpened: () => void;
  onFirstOpen?: () => Promise<void>;
  ready: boolean;
  /** Gets null when the read failed. */
  onRead: (data: Read | null) => Promise<void>;
  read: () => Promise<Read>;
}) {
  const [failed, setFailed] = useState(false);
  const [pressed, setPressed] = useState<TestPressed>(null);
  const [isPending, startTransition] = useTransition();
  const [opened, setOpened] = useState(ready || Boolean(onFirstOpen));
  const firstVisit = useRef(true);
  const screen = useRef(0);
  const waitingPress = useRef<(() => void) | null>(null);

  const start = (action: () => Promise<void>) => {
    screen.current += 1;
    setFailed(false);
    startTransition(action);
  };

  const readNow = async () => {
    screen.current += 1;
    const sentFrom = screen.current;
    const { data } = await safeAsync(() => untilNavigation(read()));

    if (data === LEFT || sentFrom !== screen.current) {
      return;
    }

    const press = waitingPress.current;
    waitingPress.current = null;

    if (press && data !== null && keeps(data)) {
      press();
    } else {
      setPressed(null);
      await onRead(data);
    }

    setOpened(true);
  };

  const readOnOpen = useEffectEvent(() => {
    markOpened();

    if (!firstVisit.current) {
      return readNow();
    }

    firstVisit.current = false;

    if (!ready) {
      return onFirstOpen ? onFirstOpen() : readNow();
    }
  });

  useEffect(() => {
    void readOnOpen();

    return () => {
      screen.current += 1;
      waitingPress.current = null;
      setOpened(false);
      setFailed(false);
      setPressed(null);
    };
  }, []);

  /** For a save with its own failure state, such as an answer counted on its question. */
  const run = (action: () => Promise<void>) => {
    if (opened) {
      start(action);
    }
  };

  return {
    failed,
    isPending: isPending || !opened,
    pressed,
    reopen: readNow,
    run,
    save: (button: TestPressed, action: () => Promise<boolean | typeof LEFT>) => {
      if (waitingPress.current) {
        return;
      }

      setPressed(button);

      const press = () =>
        start(async () => {
          const saved = await untilNavigation(action()).catch(() => false);
          setFailed(saved !== LEFT && !saved);
          setPressed(null);
        });

      if (opened) {
        press();
      } else {
        waitingPress.current = press;
      }
    },
    setFailed,
  };
}
