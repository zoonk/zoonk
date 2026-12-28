import {
  LIST_DETAIL_GRID_CLASS,
  SIDE_DETAIL_PANE_CLASS,
} from "@zoonk/learn/_components/side-detail";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense } from "react";
import { ListAloneMark } from "./list-alone-mark";

/**
 * Before anything is picked, what has no room beside the list isn't drawn, and after it the list isn't
 * (`peer-data-list-alone`).
 * - `place`: a page of a place's sidebar, from `lg`. Its list takes only what its names need and scrolls
 *   by itself, and the detail, which may hold a table, takes the rest. Each has the frame's gutter on both
 *   its sides, and the detail has the page's bottom room.
 * - `tab`: a tab of main's settings, from `xl`, whose detail is one form.
 */
const SPLITS = {
  place: {
    detail:
      "contents max-lg:peer-data-list-alone:hidden lg:border-border lg:flex lg:min-w-0 lg:flex-col lg:border-s lg:px-(--page-gutter) lg:pb-(--page-bottom)",
    grid: "lg:-mx-(--page-gutter) lg:-mb-(--page-bottom) lg:grid lg:flex-1 lg:grid-cols-[calc(16rem+2*var(--page-gutter))_minmax(0,1fr)] xl:grid-cols-[calc(17rem+2*var(--page-gutter))_minmax(0,1fr)]",
    list: "hidden max-lg:peer-data-list-alone:contents lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:min-w-0 lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-(--page-gutter) lg:pb-8",
  },
  tab: {
    detail: cn(
      "contents not-in-data-signed-in:peer-data-list-alone:hidden max-xl:peer-data-list-alone:hidden",
      SIDE_DETAIL_PANE_CLASS,
    ),
    grid: LIST_DETAIL_GRID_CLASS,
    list: "hidden peer-data-list-alone:contents xl:in-data-signed-in:contents",
  },
} as const;

/** A list that stays mounted while what's picked from it opens beside it, or in its place with no room for both. */
export function ListDetailSplit({
  children,
  kind,
  list,
}: {
  /** The open detail, or the one that opens by itself before anything is picked. */
  children: React.ReactNode;
  kind: keyof typeof SPLITS;
  list: React.ReactNode;
}) {
  const split = SPLITS[kind];

  return (
    <div className={cn("contents", split.grid)}>
      {/* An address with a part nobody can list ahead is always a picked detail's, so nothing stands in. */}
      <Suspense fallback={null}>
        <ListAloneMark />
      </Suspense>

      <div className={split.list}>{list}</div>

      <div className={split.detail} data-slot="settings-detail">
        {children}
      </div>
    </div>
  );
}
