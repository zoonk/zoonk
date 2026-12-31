/**
 * A settings tab's list and its detail from `xl`, for whoever has a session: the rows at the start
 * in the room the detail doesn't need, the detail at the column's measure on the end edge
 * (`SIDE_DETAIL_PANE_CLASS`), its Save in the page's bar. The notebook's proportions, unless `--list-column` says
 * how wide the list is.
 */
export const LIST_DETAIL_GRID_CLASS =
  "xl:in-data-signed-in:grid xl:in-data-signed-in:flex-1 xl:in-data-signed-in:grid-cols-[var(--list-column,minmax(20rem,1fr))_minmax(0,calc(var(--container-column)+var(--page-gutter)+1px))] xl:in-data-signed-in:gap-x-8";

export const SIDE_DETAIL_PANE_CLASS =
  "xl:in-data-signed-in:border-border xl:in-data-signed-in:flex xl:in-data-signed-in:min-w-0 xl:in-data-signed-in:flex-col xl:in-data-signed-in:border-s xl:in-data-signed-in:ps-(--page-gutter)";

/** A detail's title beside the list's: a size down, on the same line. */
export const SIDE_DETAIL_TITLE_CLASS = "xl:in-data-signed-in:text-section";
