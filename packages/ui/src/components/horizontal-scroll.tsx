"use client";

import { observeScrollBox, revealFocused } from "@zoonk/ui/lib/scroll-overflow";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { buttonVariants } from "./button";

/**
 * The row's own small button, as tall as the chips it scrolls, at the row's end over the fade.
 * `--scroll-inset` is the row's side padding, so the button ends on the column, and a row whose
 * fills pass the column sets `--scroll-button-inset`.
 */
const SCROLL_BUTTON_CLASS = cn(
  buttonVariants({ size: "icon-sm", variant: "outline" }),
  "bg-background hover:bg-muted absolute inset-y-0 z-10 my-auto focus-visible:ring-inset pointer-coarse:hidden",
);

/**
 * A row of chips or tabs wider than its room: the cut edge fades out, and with a mouse a chevron
 * button on that edge, on the chips' line, scrolls it (`labels` name the two). Anything else that
 * can be wider than its room (a table, a program, a keyboard) is a `SidewaysScroll`, which puts
 * nothing over what it scrolls. What scrolls is measured from its children's boxes, so a child is
 * as wide as its content (`w-max` or `min-w-max`), not cut by its own width.
 *
 * A box that scrolls cuts what reaches past it, such as a chip's focus ring and its 44px press. So
 * it's bigger than its chips, by `--scroll-inset` at the sides and 8px over and under them, and its
 * margins give that room back.
 */
function HorizontalScroll({
  className,
  children,
  labels,
  ...props
}: React.ComponentProps<"div"> & { labels: { left: string; right: string } }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Measured from its children's boxes, not `scrollWidth`: a small last item's `hit-area` reaches
  // past it and would read as content that scrolls.
  function checkScroll() {
    const el = scrollRef.current;

    if (!el) {
      return;
    }

    const viewport = el.getBoundingClientRect();
    const bounds = Array.from(el.children, (child) => child.getBoundingClientRect());

    setCanScrollLeft(bounds.some((box) => box.left < viewport.left - 1));
    setCanScrollRight(bounds.some((box) => box.right > viewport.right + 1));
  }

  const onScrollChange = useEffectEvent(checkScroll);

  useEffect(() => {
    const el = scrollRef.current;

    if (!el) {
      return;
    }

    const update = () => onScrollChange();

    el.addEventListener("scroll", update, { passive: true });
    const stop = observeScrollBox({ box: el, check: update });

    return () => {
      stop();
      el.removeEventListener("scroll", update);
    };
  }, []);

  function scroll(direction: "left" | "right") {
    scrollRef.current?.scrollBy({ behavior: "smooth", left: direction === "left" ? -200 : 200 });
  }

  return (
    <div
      className={cn(
        "relative -mx-(--scroll-inset) overflow-x-clip [--scroll-inset:--spacing(1)]",
        className,
      )}
      data-slot="horizontal-scroll"
      {...props}
    >
      <div
        className={cn(
          "-my-2 scroll-px-[min(25%,max(64px,2.25rem))] scrollbar-none overflow-x-auto overflow-y-hidden py-2 [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
          (canScrollLeft || canScrollRight) &&
            "mask-[linear-gradient(to_right,transparent,black_var(--fade-left,0px),black_calc(100%-var(--fade-right,0px)),transparent)]",
          canScrollLeft && "[--fade-left:min(25%,64px)]",
          canScrollRight && "[--fade-right:min(25%,64px)]",
        )}
        onFocus={revealFocused}
        ref={scrollRef}
      >
        {children}
      </div>

      {canScrollLeft && (
        <button
          aria-label={labels.left}
          className={cn(SCROLL_BUTTON_CLASS, "left-(--scroll-button-inset,var(--scroll-inset))")}
          onClick={() => scroll("left")}
          type="button"
        >
          <ChevronLeft />
        </button>
      )}

      {canScrollRight && (
        <button
          aria-label={labels.right}
          className={cn(SCROLL_BUTTON_CLASS, "right-(--scroll-button-inset,var(--scroll-inset))")}
          onClick={() => scroll("right")}
          type="button"
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}

/** `as="ul"` when the row is a list, so its items are the list's own. */
function HorizontalScrollContent({
  as: Element = "div",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: "div" | "ul" }) {
  return (
    <Element
      className={cn("flex w-max min-w-full gap-2 px-(--scroll-inset)", className)}
      data-slot="horizontal-scroll-content"
      {...props}
    >
      {children}
    </Element>
  );
}

export { HorizontalScroll, HorizontalScrollContent };
