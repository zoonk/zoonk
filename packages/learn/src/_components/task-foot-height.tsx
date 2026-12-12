"use client";

import { type RefObject, useLayoutEffect } from "react";

export function useTaskFootHeight(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    const root = element?.closest<HTMLElement>("[data-aside]");

    if (!element || !root) {
      return;
    }

    const viewport = window.visualViewport;

    const sizeToKeyboard = () => {
      const raised =
        viewport &&
        viewport.scale === 1 &&
        viewport.height < window.innerHeight &&
        element.contains(document.activeElement);

      if (raised) {
        root.style.setProperty("--task-height", `${viewport.height}px`);
        root.style.setProperty("--task-top", `${viewport.offsetTop}px`);
      } else {
        root.style.removeProperty("--task-height");
        root.style.removeProperty("--task-top");
      }

      root.toggleAttribute("data-keyboard", Boolean(raised));
    };

    viewport?.addEventListener("resize", sizeToKeyboard);
    viewport?.addEventListener("scroll", sizeToKeyboard);
    element.addEventListener("focusin", sizeToKeyboard);
    element.addEventListener("focusout", sizeToKeyboard);
    sizeToKeyboard();

    const update = () => root.style.setProperty("--task-dock", `${element.offsetHeight}px`);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);

    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", sizeToKeyboard);
      viewport?.removeEventListener("scroll", sizeToKeyboard);
      element.removeEventListener("focusin", sizeToKeyboard);
      element.removeEventListener("focusout", sizeToKeyboard);
      root.style.removeProperty("--task-height");
      root.style.removeProperty("--task-top");
      delete root.dataset.keyboard;
      root.style.removeProperty("--task-dock");
    };
  }, [ref]);
}
