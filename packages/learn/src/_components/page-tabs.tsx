"use client";

import { HorizontalScroll, HorizontalScrollContent } from "@zoonk/ui/components/horizontal-scroll";
import {
  TAB_CLASS,
  TAB_LIST_CLASS,
  TAB_ROW_CLASS,
  TAB_ROW_COUNT_CLASS,
  TAB_SCROLL_ROW_CLASS,
} from "@zoonk/ui/components/tab-class";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LearnLink } from "../learn-link";
import { TAB_ROW_GAP_CLASS } from "./page";

/**
 * A page's views as links, each with how many things it lists: one row, which scrolls sideways
 * when its names don't fit (a long language, or more views than a learner's data usually has).
 */
export function PageTabs({
  children,
  className,
  label,
  ...props
}: Omit<React.ComponentProps<"nav">, "aria-label"> & { label: string }) {
  const t = useExtracted();

  return (
    // The scrolling row keeps 8px under its tabs, which the margin gives back.
    <nav aria-label={label} className={cn("-mb-2", className)} {...props}>
      <HorizontalScroll
        className={cn("@container [&>button]:bottom-2", TAB_SCROLL_ROW_CLASS)}
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <HorizontalScrollContent as="ul" className={cn("items-stretch", TAB_LIST_CLASS)} data-tabs>
          {children}
        </HorizontalScrollContent>
      </HorizontalScroll>
    </nav>
  );
}

/** The same views as a column, where there's room beside what they switch. */
export function PageTabsColumn({
  children,
  label,
  ...props
}: Omit<React.ComponentProps<"nav">, "aria-label"> & { label: string }) {
  return (
    <nav aria-label={label} {...props}>
      <ul className="-mx-2.5 flex flex-col gap-0.5" data-tabs>
        {children}
      </ul>
    </nav>
  );
}

/**
 * The tabs and the views they switch. Under a detail page's header it gives back 8px of the layout's
 * 32px, so its tabs sit on the title's next row, as a section's do (`TAB_ROW_GAP_CLASS`).
 */
export function PageTabsGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(TAB_ROW_GAP_CLASS, "-mt-2", className)} {...props} />;
}

function revealTab(tab: HTMLLIElement | null) {
  tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function PageTab({
  children,
  count,
  current,
  href,
  onSelect,
  opens,
  row = false,
}: {
  children: React.ReactNode;
  /**
   * How many the tab holds, or how much of it is done, after its name; none when the page's readout
   * already says.
   */
  count?: number | string;
  current: boolean;
  href: string;
  /** Shows the tab on the page itself, which already holds every tab, instead of loading `href`. */
  onSelect?: () => void;
  /** What the tab leads on to once it's current, which its chevron says. */
  opens?: { href: string; label: string };
  /** A row of `PageTabsColumn`: its count ends the row. */
  row?: boolean;
}) {
  const leadsOn = current ? opens : undefined;

  return (
    <li
      className="[--tab-edge:min(25cqi,max(64px,2.25rem))] first:[--tab-start:var(--scroll-inset)] last:[--tab-end:var(--scroll-inset)]"
      ref={current && !row ? revealTab : undefined}
    >
      <LearnLink
        aria-current={current ? "page" : undefined}
        className={
          row
            ? TAB_ROW_CLASS
            : cn(
                TAB_CLASS,
                "px-bleed h-full min-h-7.5 max-w-[calc(100cqi-var(--tab-start,var(--tab-edge))-var(--tab-end,var(--tab-edge)))] wrap-anywhere whitespace-normal",
              )
        }
        href={leadsOn?.href ?? href}
        onNavigate={
          onSelect && !leadsOn
            ? (event) => {
                event.preventDefault();

                if (!current) {
                  onSelect();
                }
              }
            : undefined
        }
        prefetch={!onSelect || Boolean(leadsOn)}
      >
        {row ? <span className="truncate">{children}</span> : children}
        {count !== undefined && (
          <span className={row ? TAB_ROW_COUNT_CLASS : "shrink-0 font-mono text-xs tabular-nums"}>
            {count}
          </span>
        )}
        {leadsOn && (
          <>
            <span className="sr-only">{leadsOn.label}</span>
            <ChevronRightIcon aria-hidden="true" className="-me-1" />
          </>
        )}
      </LearnLink>
    </li>
  );
}
