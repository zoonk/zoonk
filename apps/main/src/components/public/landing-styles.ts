/** The public site's column: 1200px between 120px margins at 1440, 20px margins on a phone. */
export const PUBLIC_CONTAINER_CLASS = "mx-auto w-full max-w-[1280px] px-5 lg:px-10";

/** The room between the public header and a page's first screen: one value for each kind of page. */
export const FIRST_SCREEN_TOP_CLASS = {
  landing: "pt-3 sm:pt-8 lg:pt-14",
  page: "pt-6 sm:pt-10",
} as const;
