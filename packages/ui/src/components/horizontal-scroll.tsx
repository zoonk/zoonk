"use client";

import { revealFocused } from "@zoonk/ui/lib/scroll-overflow";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { buttonVariants } from "./button";

/**
 * The row's own small button, as tall as the chips it scrolls, at the row's end over the fade.
 * `--scroll-inset` is the row's side padding, so the button ends on the column.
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
 */
function HorizontalScroll({
  className,
  children,
  controls = "overlay",
  labels,
  ...props
}: React.ComponentProps<"div"> & {
  controls?: "beside" | "overlay";
  labels: { left: string; right: string };
}) {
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

    update();

    // The content is watched too: typing a longer line widens it without resizing the box.
    const observer = new ResizeObserver(update);
    observer.observe(el);

    for (const child of el.children) {
      observer.observe(child);
    }

    el.addEventListener("scroll", update, { passive: true });

    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  function scroll(direction: "left" | "right") {
    scrollRef.current?.scrollBy({ behavior: "smooth", left: direction === "left" ? -200 : 200 });
  }

  function revealItem(event: React.FocusEvent) {
    revealFocused(event);

    // The button this scroll brings beside the row pushes the item back under the fade.
    flushSync(checkScroll);
    revealFocused(event);
  }

  return (
    <div
      className={cn(
        "relative overflow-x-clip",
        controls === "beside" && "pointer-fine:flex pointer-fine:gap-1",
        className,
      )}
      data-slot="horizontal-scroll"
      {...props}
    >
      <div
        className={cn(
          "min-w-0 scroll-px-[min(25%,max(64px,2.25rem))] scrollbar-none overflow-x-auto overflow-y-hidden [--fade:min(25%,64px)] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden",
          canScrollLeft &&
            canScrollRight &&
            "mask-[linear-gradient(to_right,transparent,black_var(--fade),black_calc(100%-var(--fade)),transparent)]",
          canScrollLeft &&
            !canScrollRight &&
            "mask-[linear-gradient(to_right,transparent,black_var(--fade))]",
          !canScrollLeft &&
            canScrollRight &&
            "mask-[linear-gradient(to_right,black_calc(100%-var(--fade)),transparent)]",
        )}
        onFocus={revealItem}
        ref={scrollRef}
      >
        {children}
      </div>

      {canScrollLeft && (
        <button
          aria-label={labels.left}
          className={cn(
            SCROLL_BUTTON_CLASS,
            controls === "beside"
              ? "relative order-first size-(--control-height)"
              : "left-(--scroll-inset,0px)",
          )}
          onClick={() => scroll("left")}
          type="button"
        >
          <ChevronLeft />
        </button>
      )}

      {canScrollRight && (
        <button
          aria-label={labels.right}
          className={cn(
            SCROLL_BUTTON_CLASS,
            controls === "beside"
              ? "relative size-(--control-height)"
              : "right-(--scroll-inset,0px)",
          )}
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
      className={cn("flex w-max min-w-full gap-2 px-(--scroll-inset,0px) pb-2", className)}
      data-slot="horizontal-scroll-content"
      {...props}
    >
      {children}
    </Element>
  );
}

export { HorizontalScroll, HorizontalScrollContent };
