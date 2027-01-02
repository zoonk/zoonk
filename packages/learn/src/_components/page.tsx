import { PAGE_HEADER_CLASS } from "@zoonk/ui/components/page-header-class";
import { cn } from "@zoonk/ui/lib/utils";

export { PageTitle } from "@zoonk/ui/components/page-top";

export const PAGE_COLUMN_CLASS = "w-full min-w-0";

/**
 * A row of tabs and what's around it: 24px under the title, so on a computer the tabs sit on the
 * sidebar's second row, and 24px over the views they switch. No line under the tabs: the current
 * tab's fill says which view shows.
 */
export const TAB_ROW_GAP_CLASS = "flex min-w-0 flex-col gap-6";

/**
 * A narrower measure for the page's content on a computer (`--page-measure`): under `lg` the frame's
 * column is already about as narrow. Its bottom bar still spans the page's room, so a page with a
 * main action takes no measure: its rows run to the bar's end. A login gate is centered in the bar's
 * width, so it takes none either.
 */
const MEASURE_CLASS = {
  /** One column of rows with their controls at the end: each control stays near its label. */
  column: "lg:[--page-measure:var(--container-column)]",
  /**
   * A list on a computer: the list (20rem), the gap and the pane's inset (4rem), its hairline
   * (1px), then an entry at the column's measure.
   */
  list: "lg:[--page-measure:calc(24rem+1px+var(--container-column))]",
} as const;

export type PageMeasure = keyof typeof MEASURE_CLASS;

/** Sets the measure for what's inside, where the content takes `MEASURED_CLASS`. */
export function pageMeasureClass(measure: PageMeasure): string {
  return MEASURE_CLASS[measure];
}

export const MEASURED_CLASS = "max-w-(--page-measure)";

export function Page({
  className,
  fills = false,
  measure,
  ...props
}: React.ComponentProps<"div"> & {
  /** Reaches the foot of the screen, for a talk whose box to write in stands there. */
  fills?: boolean;
  measure?: PageMeasure;
}) {
  return (
    <div
      className={cn(
        PAGE_COLUMN_CLASS,
        fills && "flex-1",
        "flex flex-col gap-7 has-[>[data-slot=bottom-bar]]:flex-1 *:data-[slot=bottom-bar]:order-last *:data-[slot=bottom-bar]:mt-auto *:data-[slot=bottom-bar]:self-stretch",
        // The same where a box of no size of its own holds the page's blocks, such as one that's `inert` for a moment.
        "has-[>.contents>[data-slot=bottom-bar]]:flex-1 [&>.contents>[data-slot=bottom-bar]]:order-last [&>.contents>[data-slot=bottom-bar]]:mt-auto [&>.contents>[data-slot=bottom-bar]]:self-stretch",
        // The bar's own margin is taken by `mt-auto`, so the last rows keep clear of its note here.
        "[&>:has(+[data-slot=bottom-bar])]:mb-(--page-cover-over)",
        measure && [
          pageMeasureClass(measure),
          "[&>*:not([data-slot=bottom-bar],[data-account-ask],.contents)]:max-w-(--page-measure)",
        ],
        className,
      )}
      data-slot="page"
      {...props}
    />
  );
}

export function PageHeader({ className, ...props }: React.ComponentProps<"header">) {
  return (
    <header
      className={cn("flex items-end justify-between gap-4", className)}
      data-slot="page-header"
      {...props}
    />
  );
}

export function PageHeaderContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn(PAGE_HEADER_CLASS, className)} data-slot="page-header-content" {...props} />
  );
}

export function PageSubtitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-sm",
        className,
      )}
      data-slot="page-subtitle"
      {...props}
    />
  );
}

export function PageSection({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("flex min-w-0 flex-col gap-3", className)}
      data-slot="page-section"
      {...props}
    />
  );
}

export function PageSectionHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-0.5",
        className,
      )}
      data-slot="page-section-header"
      {...props}
    />
  );
}

export const PAGE_SECTION_TITLE_CLASS =
  "min-w-0 text-sm leading-5 font-semibold tracking-[-0.01em] text-balance";

/**
 * A page under a section's tab: from a tablet up the section's header is its title, so its own
 * steps down to one line of text that starts where a tab's first line does.
 */
export const SECTION_SUBPAGE_TITLE_CLASS =
  "md:min-h-0 md:py-0 md:text-sm md:leading-5 md:tracking-[-0.01em] md:[text-box:none]";

/** Its header starts on the tab's first line too, level with the list a wide screen keeps beside it. */
export const SECTION_SUBPAGE_HEADER_CLASS = "md:pt-0";

export function PageSectionTitle({ children, className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn(PAGE_SECTION_TITLE_CLASS, className)}
      data-slot="page-section-title"
      {...props}
    >
      {children}
    </h2>
  );
}

export function PageSectionDetail({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground mono-words min-w-0 font-mono text-xs tabular-nums",
        className,
      )}
      data-slot="page-section-detail"
      {...props}
    />
  );
}

export function PageSectionLabel({ children, className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      className={cn("text-muted-foreground text-compact -mb-1 pt-1 font-medium", className)}
      data-slot="page-section-label"
      {...props}
    >
      {children}
    </h3>
  );
}

export function PageSectionFooter({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground max-w-column text-compact [&_a]:soft-link leading-snug [&:lang(ja)]:[word-break:auto-phrase]",
        className,
      )}
      data-slot="page-section-footer"
      {...props}
    />
  );
}
