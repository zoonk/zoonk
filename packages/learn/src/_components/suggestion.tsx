"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerCloseButton,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { SparkleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useRef } from "react";
import { LIST_ROW_CLASS } from "./list-group";
import { NOTICE_SURFACE_CLASS } from "./notice-card";
import { ChangeSaveError } from "./save-error";
import { type Answered, useFocusOnAnswer, useFocusOnRemovedControl } from "./suggestion-focus";
import { type Presentation, PresentationContext, SuggestionRows } from "./suggestion-presentation";

export { SuggestionAction, SuggestionActions, SuggestionLinkAction } from "./suggestion-actions";

type SuggestionValue = { label: string; mark: React.ReactNode };

const SuggestionContext = createContext<SuggestionValue | null>(null);

/** Whether the page shows its own main action beside a suggestion's panel; a page whose action comes and goes says so. */
export const PageHasMainAction = createContext(true);

function useSuggestion(): SuggestionValue {
  const value = use(SuggestionContext);

  if (!value) {
    throw new Error("Suggestion parts must be used within Suggestion");
  }

  return value;
}

export function Suggestion({
  answered = false,
  children,
  className,
  focusOnMount = false,
  label,
  mark,
  ...props
}: Omit<React.ComponentProps<"section">, "aria-label" | "ref"> & {
  /**
   * Pass the answer's name ("applied", then "undone"), so a second answer such as Undo moves focus
   * too.
   */
  answered?: Answered;
  focusOnMount?: boolean;
  label: string;
  mark?: React.ReactNode;
}) {
  const section = useRef<HTMLElement>(null);

  useFocusOnAnswer({ answered, focusOnMount, section });
  useFocusOnRemovedControl(section);

  return (
    <SuggestionContext value={{ label, mark }}>
      <section
        aria-label={label}
        className={cn(
          "focus-visible:ring-ring/50 flex min-w-0 flex-col rounded-xl outline-none focus-visible:ring-[3px]",
          className,
        )}
        data-slot="suggestion"
        ref={section}
        tabIndex={-1}
        {...props}
      >
        <Drawer key={String(answered)}>{children}</Drawer>
      </section>
    </SuggestionContext>
  );
}

function SuggestionMark() {
  const { mark } = useSuggestion();
  const isRow = use(SuggestionRows);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-4 shrink-0 items-center justify-center [&>svg]:size-4",
        isRow ? "w-8" : "w-4",
        mark ? "text-muted-foreground" : "text-warning",
      )}
      data-slot="suggestion-mark"
    >
      {mark ?? <SparkleIcon />}
    </span>
  );
}

/**
 * The summary, then its actions as one element: beside it while they leave it half the row, else
 * under its words. The mark sits in the start padding, so it stays centered on the summary.
 */
const LINE_ROW_CLASS =
  "@container flex min-w-0 flex-1 flex-wrap items-center justify-between gap-y-2 wrap-break-word *:nth-2:min-w-0 *:nth-2:grow *:nth-2:basis-1/2 stacked:*:nth-2:basis-full";

const LINE_CLASS = {
  notice: {
    box: cn(NOTICE_SURFACE_CLASS, "flex items-center min-[72rem]:hidden"),
    words: "gap-x-2.5 ps-6.5 *:first:-ms-6.5",
  },
  row: {
    box: cn(
      LIST_ROW_CLASS,
      "has-[[data-slot=suggestion-open]:active]:before:bg-muted [@media(hover:hover)]:has-[[data-slot=suggestion-open]:hover]:before:bg-muted/70 min-h-14 items-center py-2",
    ),
    words: "gap-x-3 ps-11 *:first:-ms-11",
  },
} as const;

export function SuggestionLine({ children, className, ...props }: React.ComponentProps<"div">) {
  const look = LINE_CLASS[use(SuggestionRows) ? "row" : "notice"];

  return (
    <PresentationContext value="line">
      <div className={cn(look.box, className)} data-slot="suggestion-line" {...props}>
        <div className={cn(LINE_ROW_CLASS, look.words)}>
          <SuggestionMark />
          {children}
        </div>
      </div>
    </PresentationContext>
  );
}

export function SuggestionSummary({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("min-w-0 flex-1 text-sm font-medium", className)}
      data-slot="suggestion-summary"
      {...props}
    />
  );
}

/**
 * A suggestion's main action: filled in the sheet, which covers the page, and in a panel on a page
 * with no main action of its own; outline in the panel beside one, so the page keeps one filled button.
 */
export function useMainActionVariant(): "default" | "outline" {
  const inPanel = use(PresentationContext) === "panel";
  const pageHasMainAction = use(PageHasMainAction);

  return inPanel && pageHasMainAction ? "outline" : "default";
}

/** Its `::after` covers the whole row, so the row is one target with its focus ring there. */
const OPEN_ROW_CLASS =
  "after:-inset-x-bleed focus-visible:after:ring-ring/50 flex shrink-0 outline-none after:absolute after:inset-y-0 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-inset";

/** A notice's button; in a list, the row itself, which ends as the others do. */
export function SuggestionOpen({ children }: { children?: React.ReactNode }) {
  const t = useExtracted();

  if (use(SuggestionRows)) {
    return (
      <DrawerTrigger className={OPEN_ROW_CLASS} data-slot="suggestion-open">
        <span className="sr-only">{children ?? t("View")}</span>
        <RowChevron />
      </DrawerTrigger>
    );
  }

  return (
    <DrawerTrigger render={<Button className="shrink-0" size="sm" variant="outline" />}>
      {children ?? t("View")}
    </DrawerTrigger>
  );
}

export function SuggestionContent({
  children,
  className,
  everyWidth = false,
  statement = false,
}: {
  children: React.ReactNode;
  className?: string;
  /** The panel at every width, with its answers in place: no line, no sheet. */
  everyWidth?: boolean;
  /** The line says it all and the page's own bar answers it, so the line opens no sheet. */
  statement?: boolean;
}) {
  const isRow = use(SuggestionRows);

  return (
    <>
      {!isRow && (
        <PresentationContext value="panel">
          <div
            className={cn(
              NOTICE_SURFACE_CLASS,
              "flex-col gap-2.5",
              everyWidth ? "flex" : "hidden min-[72rem]:flex",
              className,
            )}
            data-slot="suggestion-panel"
          >
            {children}
          </div>
        </PresentationContext>
      )}

      {!statement && !everyWidth && <SuggestionSheet>{children}</SuggestionSheet>}
    </>
  );
}

function SuggestionSheet({ children }: { children: React.ReactNode }) {
  const { label } = useSuggestion();

  return (
    <DrawerPopup aria-label={label}>
      <PresentationContext value="sheet">
        <DrawerContent
          className="flex flex-col gap-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          data-slot="suggestion-sheet"
        >
          {children}
        </DrawerContent>
      </PresentationContext>
    </DrawerPopup>
  );
}

/**
 * The title starts on the edge the lines and buttons under it start on: the kind's mark
 * leads the summary row.
 */
export function SuggestionHeader({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const presentation = use(PresentationContext);

  if (presentation === "sheet") {
    return (
      <div className="flex items-start gap-3" data-slot="suggestion-header">
        <DrawerTitle className="min-w-0 flex-1 text-balance">{children}</DrawerTitle>
        <DrawerCloseButton label={t("Close")} />
      </div>
    );
  }

  return (
    <h2
      className="text-compact leading-snug font-semibold text-balance"
      data-slot="suggestion-header"
    >
      {children}
    </h2>
  );
}

const DESCRIPTION_SIZE: Readonly<Record<Presentation, string>> = {
  line: "text-compact leading-snug",
  panel: "text-xs leading-normal",
  sheet: "text-reading leading-normal",
};

export function SuggestionDescription({ className, ...props }: React.ComponentProps<"p">) {
  const presentation = use(PresentationContext);

  return (
    <p
      className={cn("text-muted-foreground text-pretty", DESCRIPTION_SIZE[presentation], className)}
      data-slot="suggestion-description"
      {...props}
    />
  );
}

const RESULT_SIZE: Readonly<Record<Presentation, string>> = {
  line: "min-w-0 flex-1 text-compact leading-snug",
  panel: "text-compact leading-snug",
  sheet: "text-reading leading-normal",
};

export function SuggestionResult({ className, ...props }: React.ComponentProps<"p">) {
  const presentation = use(PresentationContext);

  return (
    <p
      className={cn("font-medium", RESULT_SIZE[presentation], className)}
      data-slot="suggestion-result"
      role="status"
      {...props}
    />
  );
}

export function SuggestionSaveError({ className }: { className?: string }) {
  return <ChangeSaveError className={cn("text-compact leading-snug", className)} />;
}
