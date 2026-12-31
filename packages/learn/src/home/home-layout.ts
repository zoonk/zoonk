/** The road runs past the page's gutter to both edges, as its line does past what it shows. */
export const HOME_ROAD_CLASS = "-mx-(--page-gutter) w-auto";

/** Everything under the road shares its edges, however wide the page is. */
export const HOME_COLUMN_CLASS =
  "mt-5 flex w-full flex-1 flex-col gap-4 *:data-[slot=stage-heading]:-mb-1 lg:mt-9 lg:gap-6 lg:*:data-[slot=stage-heading]:-mb-2";

/** What the page is about, with "All stages" across from it. */
export const HEADING_CLASS = "flex items-baseline justify-between gap-3";
