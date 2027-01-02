import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { type LearnLinkComponentProps } from "../learn-context";
import { LearnLink } from "../learn-link";
import { SURFACE_CLASS } from "./surface";
import { TITLE_ROW_CLASS } from "./title-row";

/** Rows are direct children, or the items of one `ol`/`ul` directly inside. */
const LIST_GROUP_CLASS = "divided-rows person-marks flex flex-col";

/**
 * `overflow-clip`, not `overflow-hidden`: a scroll container would shrink to a line in a sheet's
 * flex column.
 */
const LIST_GROUP_PANEL_CLASS = cn(SURFACE_CLASS, LIST_GROUP_CLASS, "overflow-clip");

/**
 * The app's one list: flat rows with a hairline between them, as wide as the column. The current
 * row (`aria-current`, or `CURRENT_ROW_CLASS`), the hover and the focus draw on a fill a little past
 * the column's edges, and a highlighted row drops the hairlines touching it (`divided-rows`), so its
 * fill reads as one shape. `panel` is only for a self-contained list, such as one inside a sheet.
 * A caller's `data-slot` names the list; `data-list` marks every list, whatever its name.
 */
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
      data-slot="list-group"
      {...props}
      className={cn(variant === "panel" ? LIST_GROUP_PANEL_CLASS : LIST_GROUP_CLASS, className)}
      data-list={variant}
    />
  );
}

/** A row under an indent (`nested-rows`, a route) reaches back to the column with its fill (craft E7). */
export const LIST_ROW_CLASS = cn(
  "relative isolate flex w-full min-w-0 items-stretch gap-3 text-left",
  "aria-[current]:before:bg-muted data-highlighted:before:bg-muted aria-[current]:before:forced-bar before:-inset-e-bleed before:pointer-events-none before:absolute before:inset-y-0.5 before:-inset-s-[calc(var(--spacing-bleed)+var(--row-indent,0px))] before:-z-10 before:rounded-lg before:transition-colors",
  "in-data-[list=panel]:px-4 in-data-[list=panel]:before:inset-0 in-data-[list=panel]:before:rounded-none",
);

/** Forced colors draw focus as an outline on the row, not its fill (`globals.css`), so it keeps clear of the words. */
export const LIST_ROW_INTERACTIVE_CLASS = cn(
  LIST_ROW_CLASS,
  "outline-offset-4 in-data-[list=panel]:-outline-offset-2",
  "hover:before:bg-muted/70 active:before:bg-muted held-pressed:before:bg-muted press focus-visible:before:ring-ring/50 outline-none select-none [--press-scale:0.99] focus-visible:before:ring-[3px] focus-visible:before:ring-inset",
);

/** A fold's panel clips what it folds, so it reaches as far as its rows' fills do (craft E7). */
export const ROW_FOLD_CLASS = "-mx-bleed px-bleed";

export const CURRENT_ROW_CLASS = "before:bg-muted before:forced-bar hover:before:bg-muted";

/**
 * The room of what other rows end with, empty, on a row without it: the value before it ends where
 * theirs do. A chevron's, unless `className` sizes it.
 */
export function ListRowEndSpace({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-4 shrink-0", className)}
      data-slot="list-row-end-space"
    />
  );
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

export function ListRowIconLink({
  className,
  href,
  icon,
  title,
  trailing,
}: {
  className?: string;
  href: string;
  icon: React.ReactNode;
  title: string;
  /** Such as what it's set to now, at the row's end. */
  trailing?: React.ReactNode;
}) {
  return (
    <ListRowLink className={className} href={href}>
      <ListRowLeading>
        <ListRowIcon>{icon}</ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      {trailing && <ListRowTrailing>{trailing}</ListRowTrailing>}
    </ListRowLink>
  );
}

/** A row that opens something, with its own button at its end, outside the link. */
export function ListRowLinkWithAction({
  action,
  children,
  className,
  href,
  lessonWritten,
}: {
  action: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  href: string;
  lessonWritten?: boolean;
}) {
  return (
    <div className="flex items-center gap-1" data-slot="list-row-with-action">
      <LearnLink
        className={cn(LIST_ROW_INTERACTIVE_CLASS, "min-w-0 flex-1", className)}
        href={href}
        lessonWritten={lessonWritten}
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
        // Held, not busy, a row dims as a button does, on every platform.
        "group/busy aria-disabled:not-aria-busy:pointer-events-none aria-disabled:not-aria-busy:opacity-50",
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
        "text-muted-foreground flex size-(--row-icon,1rem) shrink-0 items-center justify-center [&_svg]:size-4",
        MARK_ALIGN_CLASS,
        className,
      )}
      data-slot="list-row-icon"
      {...props}
    />
  );
}

/** A sticker or a face at a row's start, sized by this room (`size="100cqw"`). */
export function ListRowPicture({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "@container-size grid size-10 shrink-0 place-items-center self-center",
        className,
      )}
      data-slot="list-row-picture"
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

export function ListRowDescription({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("text-muted-foreground text-xs", className)}
      data-slot="list-row-description"
      {...props}
    />
  );
}

/** With none, the row goes on with the number above it and keeps its place. */
export function ListRowNumber({ children }: { children: number | null }) {
  return (
    <ListRowLeading className="text-muted-foreground font-mono text-xs tabular-nums">
      {children ?? (
        <span aria-hidden="true" className="invisible">
          {0}
        </span>
      )}
    </ListRowLeading>
  );
}

const DIGIT = /\p{N}/u;

/**
 * What a row says at its end: a number, a day or a price in the number face, and words ("Being
 * written") in the text face. The row draws its own chevron after it (`ListRowLink`).
 */
export function ListRowTrailing({ children, className, ...props }: React.ComponentProps<"span">) {
  const isWords = typeof children === "string" && !DIGIT.test(children);

  return (
    <span
      className={cn(
        "text-muted-foreground mono-words flex min-w-0 items-center gap-2 font-mono text-xs tabular-nums empty:hidden",
        isWords && "font-sans",
        className,
      )}
      data-slot="list-row-trailing"
      {...props}
    >
      {children}
    </span>
  );
}
