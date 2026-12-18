"use client";

import { type RefObject, useLayoutEffect } from "react";
import { followKeyboard } from "./task-keyboard";

export function useTaskFootHeight(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    const root = element?.closest<HTMLElement>("[data-aside]");

    if (!element || !root) {
      return;
    }

    const stopFollowing = followKeyboard({ area: element, root });
    const update = () => root.style.setProperty("--task-dock", `${element.offsetHeight}px`);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);

    return () => {
      observer.disconnect();
      stopFollowing();
      root.style.removeProperty("--task-dock");
    };
  }, [ref]);
}
