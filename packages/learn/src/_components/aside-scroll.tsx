"use client";

import { canScrollAlong, observeScrollBox } from "@zoonk/ui/lib/scroll-overflow";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

/** A task can place the panel's content inside its main column, outside the aside in the DOM. */
function panelName(box: HTMLElement) {
  const aside = box.closest("[data-aside]")?.querySelector("[data-slot=task-aside]");
  return aside?.querySelector("[data-slot=task-aside-header] h2")?.id ?? aside?.id ?? "";
}

export function TaskAsideScroll({ className, ...props }: React.ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const [labelId, setLabelId] = useState<string>();

  useEffect(() => {
    const box = ref.current;

    if (!box) {
      return;
    }

    return observeScrollBox({
      box,
      check: () => setLabelId(canScrollAlong(box, "y") ? panelName(box) : undefined),
    });
  }, []);

  const scrolls = labelId !== undefined;

  return (
    <div
      aria-labelledby={labelId || undefined}
      className={cn(
        className,
        scrolls &&
          "scroll-fade-b focus-visible:shadow-ring/50 -outline-offset-2 outline-none focus-visible:shadow-[inset_3px_0,inset_-3px_0]",
      )}
      ref={ref}
      role={labelId ? "region" : undefined}
      tabIndex={scrolls ? 0 : undefined}
      {...props}
    />
  );
}
