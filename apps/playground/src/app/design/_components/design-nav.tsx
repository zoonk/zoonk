"use client";

import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { TAB_SCROLL_ROW_CLASS } from "@zoonk/ui/components/tab-class";
import { cn } from "@zoonk/ui/lib/utils";
import { usePathname } from "next/navigation";
import { TabNav } from "../../_components/tab-nav";
import { DESIGN_PAGES } from "./pages";

/** A scrolling row under `lg`, which reaches the screen's edges, and a list beside the page above. */
export function DesignNav() {
  const pathname = usePathname();

  return (
    <HorizontalScroll
      className={cn(TAB_SCROLL_ROW_CLASS, "min-w-0 lg:sticky lg:top-6 lg:self-start")}
      labels={{ left: "Scroll left", right: "Scroll right" }}
    >
      <TabNav
        className="mx-0 w-max min-w-full px-(--scroll-inset) lg:w-auto lg:flex-col"
        label="Design system"
        options={DESIGN_PAGES.map((page) => ({ ...page, isActive: pathname === page.href }))}
      />
    </HorizontalScroll>
  );
}
