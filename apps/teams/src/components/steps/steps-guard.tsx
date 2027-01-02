"use client";

import { usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { useRef } from "react";

const DOUBLE_PRESS_MS = 400;

/**
 * Around steps that take each other's place: the second of two quick presses was for the step before, so it never
 * answers one nobody saw. `shown` names the step on screen.
 */
export function StepsGuard({ children, shown }: { children: React.ReactNode; shown: string }) {
  const guard = usePressGuard(shown);
  const key = useRef<{ at: number; on: string } | null>(null);

  return (
    <div
      className="contents"
      {...guard}
      onClickCapture={(event) => {
        // Enter presses whatever the main action is, which another step has just changed.
        if (event.detail === 0) {
          const last = key.current;
          key.current = { at: event.timeStamp, on: shown };

          if (last && last.on !== shown && event.timeStamp - last.at < DOUBLE_PRESS_MS) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
        }

        guard.onClickCapture(event);
      }}
    >
      {children}
    </div>
  );
}
