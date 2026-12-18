"use client";

import { type RefObject, useLayoutEffect } from "react";

/**
 * Safari keeps the window's full height under its on-screen keyboard, since it doesn't take
 * `interactive-widget=resizes-content`. While focus inside `area` has the keyboard up, `root` gets
 * `data-keyboard` and the edges of what the keyboard leaves in sight: `--task-top` and
 * `--task-bottom`, measured from the page's height, which fixed pieces are placed in: Safari's
 * `innerHeight` shrinks by what it has scrolled. Chrome on Android shrinks the page itself, so it
 * never reports one. A keyboard that leaves less than `least` in sight isn't followed.
 */
export function followKeyboard({
  area,
  least = 0,
  root,
}: {
  area: HTMLElement;
  least?: number;
  root: HTMLElement;
}) {
  const viewport = window.visualViewport;

  const sizeToKeyboard = () => {
    const page = document.documentElement.clientHeight;

    const raised =
      viewport &&
      viewport.scale === 1 &&
      viewport.height < page &&
      viewport.height >= least &&
      area.contains(document.activeElement);

    if (raised) {
      const bottom = page - viewport.height - viewport.offsetTop;

      root.style.setProperty("--task-bottom", `${bottom}px`);
      root.style.setProperty("--task-top", `${viewport.offsetTop}px`);
    } else {
      root.style.removeProperty("--task-bottom");
      root.style.removeProperty("--task-top");
    }

    root.toggleAttribute("data-keyboard", Boolean(raised));
  };

  viewport?.addEventListener("resize", sizeToKeyboard);
  viewport?.addEventListener("scroll", sizeToKeyboard);
  area.addEventListener("focusin", sizeToKeyboard);
  area.addEventListener("focusout", sizeToKeyboard);
  sizeToKeyboard();

  return () => {
    viewport?.removeEventListener("resize", sizeToKeyboard);
    viewport?.removeEventListener("scroll", sizeToKeyboard);
    area.removeEventListener("focusin", sizeToKeyboard);
    area.removeEventListener("focusout", sizeToKeyboard);
    root.style.removeProperty("--task-bottom");
    root.style.removeProperty("--task-top");
    delete root.dataset.keyboard;
  };
}

/** Under this, as beside a phone's keyboard in landscape, a frame's header and bar leave its body no line. */
const FRAME_LEAST = 300;

/**
 * A frame that fits the window fits what the keyboard leaves of it (`followKeyboard`), while that
 * holds its body; otherwise the page scrolls as the browser has it.
 */
export function useFrameKeyboard(ref: RefObject<HTMLElement | null>, follows: boolean) {
  useLayoutEffect(() => {
    const frame = ref.current;

    if (!frame || !follows) {
      return;
    }

    return followKeyboard({ area: frame, least: FRAME_LEAST, root: frame });
  }, [follows, ref]);
}
