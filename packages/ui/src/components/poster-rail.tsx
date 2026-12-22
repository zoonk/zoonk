"use client";

import { observeScrollBox, revealFocused } from "@zoonk/ui/lib/scroll-overflow";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

const SLACK = 4;

/**
 * Posters side by side that scroll across the page, the way a store shows its screenshots. The next
 * poster shows at the edge; with a mouse, a round button on each side that has more scrolls there.
 * The keyboard's arrows scroll the rail itself, so the buttons are out of its way.
 */
export function PosterRail({ children, label }: { children: ReactNode; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const box = rail.current;

    if (!box) {
      return;
    }

    const check = () => {
      setMore({
        left: box.scrollLeft > SLACK,
        right: box.scrollLeft + box.clientWidth < box.scrollWidth - SLACK,
      });
    };

    box.addEventListener("scroll", check, { passive: true });
    const stop = observeScrollBox({ box, check });

    return () => {
      box.removeEventListener("scroll", check);
      stop();
    };
  }, []);

  /** A press moves by the posters that fit whole, and the rail snaps to the next one. */
  const scroll = (way: -1 | 1) => {
    const poster = rail.current?.firstElementChild?.getBoundingClientRect().width ?? 0;
    const room = rail.current?.clientWidth ?? 0;
    rail.current?.scrollBy({ left: way * Math.max(poster, room - poster * 2) });
  };

  return (
    <div className="st-rail-box">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- It only scrolls to the poster that took focus. */}
      <div
        aria-label={label}
        className="st-rail"
        data-slot="poster-rail"
        onFocus={revealFocused}
        ref={rail}
        role="region"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrolling region needs a stop for the keyboard's arrows.
        tabIndex={0}
      >
        {children}
      </div>
      {more.left && (
        <button
          aria-hidden
          className="st-rail-button"
          data-way="left"
          onClick={() => scroll(-1)}
          tabIndex={-1}
          type="button"
        >
          <ChevronLeft />
        </button>
      )}
      {more.right && (
        <button
          aria-hidden
          className="st-rail-button"
          data-way="right"
          onClick={() => scroll(1)}
          tabIndex={-1}
          type="button"
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
