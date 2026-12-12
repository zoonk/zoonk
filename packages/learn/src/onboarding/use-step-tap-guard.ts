import { useLayoutEffect, useRef } from "react";

const REPEAT_TAP_MS = 400;

/** Touch browsers can send two single clicks across a screen change, even after a slow save. */
export function useStepTapGuard(step: string) {
  const touched = useRef<string | null>(null);
  const guardUntil = useRef(0);

  useLayoutEffect(() => {
    guardUntil.current =
      touched.current !== null && touched.current !== step ? performance.now() + REPEAT_TAP_MS : 0;

    touched.current = null;
  }, [step]);

  return (event: React.MouseEvent) => {
    if (
      event.detail === 0 ||
      !(event.nativeEvent instanceof PointerEvent) ||
      event.nativeEvent.pointerType !== "touch" ||
      !(event.target instanceof Element) ||
      !event.target.closest("button")
    ) {
      ignoreRepeatTap(event);
      return;
    }

    if (performance.now() < guardUntil.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    touched.current = step;
  };
}

export function ignoreRepeatTap(event: React.MouseEvent) {
  if (event.detail > 1) {
    event.preventDefault();
    event.stopPropagation();
  }
}
