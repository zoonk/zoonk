"use client";

import {
  LIST_DETAIL_GRID_CLASS,
  SIDE_DETAIL_PANE_CLASS,
} from "@zoonk/learn/_components/side-detail";
import { isFocusLost } from "@zoonk/learn/_utils/is-focus-lost";
import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import { cn } from "@zoonk/ui/lib/utils";
import { useSelectedLayoutSegment } from "next/navigation";
import { createContext, use, useCallback, useLayoutEffect, useRef, useState } from "react";

/** Tells the split which detail shows now, and hears back whether it replaced another. */
const ShowDetailContext = createContext<(detail: string | null) => boolean>(() => false);

/**
 * What was pressed leaves with the detail it was in, so the one that takes its place beside the list
 * takes focus on its title. One nobody can see is the list alone: nothing has taken a place.
 */
export function useFocusDetailThatReplaced(detail: string) {
  const show = use(ShowDetailContext);

  useLayoutEffect(() => {
    const title = document.querySelector<HTMLElement>(
      '[data-slot="settings-detail"] [data-slot="page-title"]',
    );

    const replaced = show(title?.checkVisibility() ? detail : null);

    if (replaced && isFocusLost(document.activeElement)) {
      title?.focus({ preventScroll: true });
    }
  }, [detail, show]);
}

/** On the page the list alone stands for, so the first paint knows it before the address does. */
export function ListComesFirst() {
  return <span data-list-first hidden />;
}

/** Read apart from the split, which is drawn before anybody has asked for an address. */
function WatchPicked({ onChange }: { onChange: (picked: boolean) => void }) {
  const picked = useSelectedLayoutSegment() !== null;
  useLayoutEffect(() => onChange(picked), [onChange, picked]);
  return null;
}

/** `first` is until the page hydrates: by then only one page is in the document, so it can be asked. */
const LIST_CLASS = {
  alone: "contents",
  first: "hidden in-has-data-list-first:contents xl:in-data-signed-in:contents",
  picked: "hidden xl:in-data-signed-in:contents",
} as const;

const PANE_CLASS = {
  alone: "hidden",
  first: "contents in-has-data-list-first:hidden",
  picked: "contents",
} as const;

/** A list of names is as wide as names are, and the detail stands next to it on any screen. */
const NAMES_GRID_CLASS =
  "xl:in-data-signed-in:grid-cols-[20rem_minmax(0,calc(var(--container-column)+var(--page-gutter)+1px))]";

/** Its edge runs down to the screen's, past the room every page leaves under itself. */
const PANE_TO_THE_END_CLASS =
  "xl:in-data-signed-in:-mb-(--page-bottom) xl:in-data-signed-in:pb-(--page-bottom)";

/** For whoever has a link to one detail and no list (`data-no-list` in it): the detail is the page. */
const NO_LIST = {
  list: "in-has-data-no-list:hidden!",
  pane: "has-data-no-list:contents!",
  split: "has-data-no-list:contents!",
} as const;

/**
 * A section's list, and where a detail has a pane (`LIST_DETAIL_GRID_CLASS`) the open one beside it.
 * Anywhere else the list is the page (`ListComesFirst`) and what's picked takes its place. It's the
 * layout's, so the list stays while details come and go.
 */
export function ListDetailSplit({
  children,
  isNames = false,
  list,
}: {
  children: React.ReactNode;
  /** The list says only what each detail is called, with nothing at a row's end. */
  isNames?: boolean;
  list: React.ReactNode;
}) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const shown = useRef<string | null>(null);

  const show = useCallback((detail: string | null) => {
    const replaced = shown.current !== null && detail !== null && shown.current !== detail;
    shown.current = detail;
    return replaced;
  }, []);

  const look = picked ? "picked" : "alone";
  const state = picked === null ? "first" : look;

  return (
    <ShowDetailContext value={show}>
      <div
        className={cn(
          "contents",
          LIST_DETAIL_GRID_CLASS,
          isNames && NAMES_GRID_CLASS,
          NO_LIST.split,
        )}
      >
        <div className={cn(LIST_CLASS[state], NO_LIST.list)}>{list}</div>

        <div
          className={cn(
            PANE_CLASS[state],
            SIDE_DETAIL_PANE_CLASS,
            PANE_TO_THE_END_CLASS,
            NO_LIST.pane,
          )}
          data-slot="settings-detail"
        >
          {children}
        </div>
      </div>
      <AfterHydration>
        <WatchPicked onChange={setPicked} />
      </AfterHydration>
    </ShowDetailContext>
  );
}
