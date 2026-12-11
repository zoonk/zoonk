/** The public site's column: 1200px between 120px margins at 1440, 20px margins on a phone. */
export const PUBLIC_CONTAINER_CLASS = "mx-auto w-full max-w-[1280px] px-5 lg:px-10";

export const PUBLIC_BAND_CLASS = "py-14 sm:py-20 lg:py-24";

/** The room between the public header and a page's first screen: one value for each kind of page. */
export const FIRST_SCREEN_TOP_CLASS = {
  landing: "pt-3 sm:pt-8 lg:pt-14",
  page: "pt-6 sm:pt-10",
  pricing: "pt-12 lg:pt-24",
} as const;

export const HERO_CLASS = `${PUBLIC_CONTAINER_CLASS} ${FIRST_SCREEN_TOP_CLASS.page} grid grid-cols-1 gap-10 pb-4 lg:grid-cols-[minmax(0,1fr)_444px] lg:items-start lg:gap-14`;

export const HERO_LEAD_CLASS = "text-lead mt-4 max-w-[600px] sm:mt-5";
