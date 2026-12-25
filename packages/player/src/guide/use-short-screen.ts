import { useSyncExternalStore } from "react";

/** In lines of text: under it, a question and its answers in the bar leave no room for the drawing. */
const SHORT_SCREEN_REM = 26;

function subscribe(onChange: () => void) {
  addEventListener("resize", onChange);
  return () => removeEventListener("resize", onChange);
}

function isShort(): boolean {
  const rem = Number(getComputedStyle(document.documentElement).fontSize.replace("px", ""));
  return innerHeight / rem < SHORT_SCREEN_REM;
}

/** Large text on a small phone, or a phone on its side. */
export function useShortScreen(): boolean {
  return useSyncExternalStore(subscribe, isShort, () => false);
}
