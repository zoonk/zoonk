import { useRef } from "react";

export function useRevealChoice() {
  const last = useRef<HTMLLabelElement | null>(null);

  function reveal() {
    last.current?.scrollIntoView({ block: "nearest" });
  }

  function observe(list: HTMLDivElement | null) {
    if (!list) {
      return;
    }

    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }

  function select(row: HTMLLabelElement | null) {
    last.current = row;
    requestAnimationFrame(reveal);
  }

  return { observe, select };
}
