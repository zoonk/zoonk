import { useLayoutEffect, useRef } from "react";

const REPEAT_TAP_MS = 400;

/**
 * Touch browsers can send two single clicks across a screen change, even after a slow save. A slow
 * phone can deliver the second one long after it was made, so when it was made decides.
 */
export function useStepTapGuard(step: string) {
  const touchDown = useRef<number | null>(null);
  const touched = useRef<string | null>(null);
  const guardUntil = useRef(0);

  useLayoutEffect(() => {
    guardUntil.current =
      touched.current !== null && touched.current !== step ? performance.now() + REPEAT_TAP_MS : 0;

    touched.current = null;
  }, [step]);

  return {
    onClickCapture: (event: React.MouseEvent) => {
      if (
        touchDown.current === null ||
        event.detail === 0 ||
        !(event.target instanceof Element) ||
        !event.target.closest("button")
      ) {
        ignoreRepeatTap(event);
        return;
      }

      // iPhone Safari stamps a click as it delivers it, and a later tap's down can come before this click.
      if (Math.min(touchDown.current, event.timeStamp) < guardUntil.current) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      touched.current = step;
    },
    // WebKit can report a touch as a mouse click. Pointer down still knows what the learner used.
    onPointerDownCapture: (event: React.PointerEvent) => {
      touchDown.current = event.pointerType === "touch" ? event.timeStamp : null;
    },
  };
}

export function ignoreRepeatTap(event: React.MouseEvent) {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  }
}
