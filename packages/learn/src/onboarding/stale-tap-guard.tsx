"use client";

import { type ReactNode, createContext, use, useLayoutEffect, useRef } from "react";

/** About one double-tap: a learner moving on screen after screen on purpose is slower than this. */
const GUARD_MS = 400;

/** A press this recent before a screen shows is the one that showed it. */
const SHOWN_BY_PRESS_MS = 1000;

type Guard = { armed: boolean; pressedAt: number; screen: string; shownAt: number };

const StaleTapContext = createContext<{ current: Guard } | null>(null);

/**
 * The next screen's buttons sit where the last one's were, so a second tap on a button that moved
 * the screen would press the next screen's. For a moment after a tap moves on, taps on the bar
 * count for nothing; keyboard and assistive activations always count.
 */
export function StaleTapGuard({ children, screen }: { children: ReactNode; screen: string }) {
  const guard = useRef<Guard>({ armed: false, pressedAt: -Infinity, screen, shownAt: 0 });

  useLayoutEffect(() => {
    const now = performance.now();
    const armed = now - guard.current.pressedAt < SHOWN_BY_PRESS_MS;
    guard.current = { ...guard.current, armed, screen, shownAt: now };
  }, [screen]);

  return <StaleTapContext value={guard}>{children}</StaleTapContext>;
}

/** For the bar's actions; outside a `StaleTapGuard` every press counts. */
export function useStaleTapCapture(): { onClickCapture?: (event: React.MouseEvent) => void } {
  const guard = use(StaleTapContext);

  if (!guard) {
    return {};
  }

  return {
    onClickCapture: (event) => {
      // A keyboard or assistive activation reports no clicks: it's always meant.
      if (event.detail === 0) {
        return;
      }

      const now = performance.now();
      const { armed, shownAt } = guard.current;

      if (armed && now - shownAt < GUARD_MS) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      guard.current = { ...guard.current, pressedAt: now };
    },
  };
}
