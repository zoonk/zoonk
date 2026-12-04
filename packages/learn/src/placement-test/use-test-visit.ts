"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { type TestPressed } from "./test-offer";

/**
 * A visit to a test screen: the read that opens it and the saves made from it. A screen drawn
 * before this visit's read, such as a question the learner left and came back to or a copy the
 * browser kept, can't be answered until the read says where the test is. A button pressed on it
 * meanwhile waits for the read, and goes through only when the read keeps that screen. A read
 * lands only on the screen it was sent from: once the screen is hidden or the learner pressed
 * something, it no longer says where they are.
 */
export function useTestVisit<Read>({
  keeps,
  onRead,
  opened: openedAtFirst = false,
  read,
}: {
  /** Whether the screen on show is the one this read would open. */
  keeps: (data: Read) => boolean;
  /** Gets null when the read failed. */
  onRead: (data: Read | null) => Promise<void>;
  /** The first visit opens on what the server rendered for this request, so it can be pressed at once. */
  opened?: boolean;
  read: () => Promise<Read>;
}) {
  const [failed, setFailed] = useState(false);
  const [pressed, setPressed] = useState<TestPressed>(null);
  const [isPending, startTransition] = useTransition();
  const [opened, setOpened] = useState(openedAtFirst);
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
    const { data } = await safeAsync(read);

    if (sentFrom !== screen.current) {
      return;
    }

    const press = waitingPress.current;
    waitingPress.current = null;
    setOpened(true);

    if (press && data !== null && keeps(data)) {
      press();
      return;
    }

    setPressed(null);
    await onRead(data);
  };

  const readOnOpen = useEffectEvent(readNow);

  useEffect(() => {
    void readOnOpen();

    return () => {
      screen.current += 1;
      waitingPress.current = null;
      setOpened(false);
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
    save: (button: TestPressed, action: () => Promise<boolean>) => {
      if (waitingPress.current) {
        return;
      }

      setPressed(button);

      const press = () =>
        start(async () => {
          const saved = await action().catch(() => false);
          setFailed(!saved);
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
