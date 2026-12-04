import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { type LearnLinkComponentProps } from "../learn-context";
import { LearnLink } from "../learn-link";
import { SURFACE_CLASS } from "./surface";
import { TITLE_ROW_CLASS } from "./title-row";

/** Rows are direct children, or the items of one `ol`/`ul` directly inside. */
const LIST_GROUP_CLASS = "divided-rows flex flex-col";

/**
 * `overflow-clip`, not `overflow-hidden`: a scroll container would shrink to a line in a sheet's
 * flex column.
 */
const LIST_GROUP_PANEL_CLASS = cn(SURFACE_CLASS, LIST_GROUP_CLASS, "overflow-clip");

export function ListGroup({
  as: Group = "div",
  className,
  variant = "flat",
  ...props
}: React.HTMLAttributes<HTMLElement> &
  Pick<React.ComponentProps<"ol">, "reversed" | "start" | "type"> & {
    as?: "div" | "ol" | "ul";
    variant?: "flat" | "panel";
  }) {
  return (
    <Group
      {...props}
      className={cn(variant === "panel" ? LIST_GROUP_PANEL_CLASS : LIST_GROUP_CLASS, className)}
      data-list={variant}
      data-slot="list-group"
    />
  );
}

/** A row under an indent (`nested-rows`, a route) reaches back to the column with its fill (craft E7). */
export const LIST_ROW_CLASS = cn(
  "relative isolate flex w-full min-w-0 items-stretch gap-3 text-left",
  "aria-[current]:before:bg-muted data-highlighted:before:bg-muted before:pointer-events-none before:absolute before:inset-y-0.5 before:-inset-s-[(--spacing(2.5)+var(--row-indent,0px))] before:-inset-e-2.5 before:-z-10 before:rounded-lg before:transition-colors",
  "in-data-[list=panel]:px-4 in-data-[list=panel]:before:inset-0 in-data-[list=panel]:before:rounded-none",
);

export const LIST_ROW_INTERACTIVE_CLASS = cn(
  LIST_ROW_CLASS,
  "hover:before:bg-muted/70 active:before:bg-muted held-pressed:before:bg-muted press focus-visible:before:ring-ring/50 outline-none select-none [--press-scale:0.99] focus-visible:before:ring-[3px] focus-visible:before:ring-inset",
);

/** A fold's panel clips what it folds, so it reaches as far as its rows' fills do (craft E7). */
export const ROW_FOLD_CLASS = "-mx-2.5 px-2.5";

export const CURRENT_ROW_CLASS = "before:bg-muted hover:before:bg-muted";

/** The same chevron after a 12px line, such as a header's "1 of 4". */
export const SMALL_CHEVRON_CLASS =
  "edge -me-(--edge-pull) size-3.5 shrink-0 [--icon-size:--spacing(3.5)]";

/**
 * The chevron's slot, empty, at the end of a row that can't be opened: the value before it ends
 * where the other rows' values do.
 */
export function ListRowChevronSpace() {
  return <span aria-hidden="true" className="size-4 shrink-0" />;
}

export function ListRow({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(LIST_ROW_CLASS, className)} data-slot="list-row" {...props} />;
}

export function ListRowLink({
  children,
  className,
  current,
  end,
  href,
  lessonWritten,
  onClick,
  prefetch,
}: {
  children: React.ReactNode;
  className?: string;
  /** The page it opens is the one showing beside the list. */
  current?: boolean;
  end?: React.ReactNode;
  href: string;
  lessonWritten?: boolean;
  onClick?: LearnLinkComponentProps["onClick"];
  prefetch?: LearnLinkComponentProps["prefetch"];
}) {
  return (
    <LearnLink
      aria-current={current ? "page" : undefined}
      className={cn(LIST_ROW_INTERACTIVE_CLASS, className)}
      href={href}
      lessonWritten={lessonWritten}
      onClick={onClick}
      prefetch={prefetch}
    >
      {children}
      {end ?? <RowChevron />}
    </LearnLink>
  );
}

/** A row that opens something, with its own button at its end, outside the link. */
export function ListRowLinkWithAction({
  action,
  children,
  className,
  href,
  lessonWritten,
  prefetch,
}: {
  action: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  href: string;
  lessonWritten?: boolean;
  prefetch?: LearnLinkComponentProps["prefetch"];
}) {
  return (
    <div className="flex items-center gap-1" data-slot="list-row-with-action">
      <LearnLink
        className={cn(LIST_ROW_INTERACTIVE_CLASS, "min-w-0 flex-1", className)}
        href={href}
        lessonWritten={lessonWritten}
        prefetch={prefetch}
      >
        {children}
      </LearnLink>
      {action}
    </div>
  );
}

/**
 * `disabled` keeps the row in focus, as Button's `focusableWhenDisabled` does, so a row waiting on
 * its press doesn't drop keyboard focus to the page.
 */
export function ListRowButton({
  children,
  className,
  chevron = true,
  disabled = false,
  onClick,
  ...props
}: React.ComponentProps<"button"> & { chevron?: boolean }) {
  return (
    <button
      aria-disabled={disabled || undefined}
      className={cn(
        LIST_ROW_INTERACTIVE_CLASS,
        "group/busy aria-disabled:not-aria-busy:pointer-events-none",
        className,
      )}
      data-slot="list-row"
      onClick={disabled ? undefined : onClick}
      // A press made before the page hydrates marks it held, its chevron turned to a spinner.
      suppressHydrationWarning
      type="button"
      {...props}
    >
      {children}
      {chevron && <RowChevron />}
    </button>
  );
}

/**
 * Beside three lines or more a mark sits on the first (craft E5), centered on the first line's box.
 * A mark taller than the line starts level with the text.
 */
const MARK_ALIGN_CLASS = "self-center beside-three-lines:row-first-line";

export function ListRowLeading({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "flex min-w-4 shrink-0 items-center justify-center empty:hidden",
        MARK_ALIGN_CLASS,
        className,
      )}
      data-slot="list-row-leading"
      {...props}
    />
  );
}

export function ListRowIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-muted-foreground flex size-4 shrink-0 items-center justify-center [&_svg]:size-4",
        MARK_ALIGN_CLASS,
        className,
      )}
      data-slot="list-row-icon"
      {...props}
    />
  );
}

/** A row's `ListRowContent` and its `ListRowTrailing`, which goes in here so it can move under the content. */
export function ListRowBody({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        TITLE_ROW_CLASS,
        "min-h-control min-w-0 flex-1 gap-y-0.5 py-(--row-pad)",
        "*:data-[slot=list-row-content]:min-h-0 *:data-[slot=list-row-content]:py-0",
        className,
      )}
      data-slot="list-row-body"
      {...props}
    />
  );
}

export function ListRowContent({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-h-control flex min-w-0 flex-1 flex-col justify-center gap-px py-(--row-pad)",
        className,
      )}
      data-slot="list-row-content"
      {...props}
    />
  );
}

export function ListRowTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("text-sm font-medium text-balance wrap-break-word", className)}
      data-slot="list-row-title"
      {...props}
    />
  );
}

/**
 * The number starts on the edge every other row's text does, and the title and its `description`
 * keep a column of their own after it, so a wrapped line starts under the title's first word.
 */
export function ListRowNumberedTitle({
  children,
  className,
  description,
  highest,
  number,
  textClassName,
}: {
  children: React.ReactNode;
  className?: string;
  description?: React.ReactNode;
  /** The list's highest number: shorter numbers pad to its width, so every title starts on one edge. */
  highest?: number;
  number: number;
  textClassName?: string;
}) {
  return (
    <span className={cn("flex items-start", className)}>
      <span
        className="text-muted-foreground flex h-5 shrink-0 items-center font-mono text-xs whitespace-pre tabular-nums"
        data-slot="list-row-lead"
      >
        {`${number}. `.padStart(String(highest ?? number).length + 2)}
      </span>
      <span className="flex min-w-0 flex-col">
        <ListRowTitle className={textClassName}>{children}</ListRowTitle>
        {description && <span className="flex flex-col pt-px empty:hidden">{description}</span>}
      </span>
    </span>
  );
}

export function ListRowDescription({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("text-muted-foreground text-xs", className)}
      data-slot="list-row-description"
      {...props}
    />
  );
}

export function ListRowTrailing({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground flex min-w-0 items-center gap-2 font-mono text-xs tabular-nums",
        className,
      )}
      data-slot="list-row-trailing"
      {...props}
    />
  );
}
