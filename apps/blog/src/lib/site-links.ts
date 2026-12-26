import { SITE_URL } from "@zoonk/utils/url";

/** The one way in, in the words every public page uses: the goal box, and the header's button. */
export const START = { href: `${SITE_URL}/start`, label: "Build my plan" } as const;

/** The main site's pages, named as its own header names them. */
export const SITE_LINKS = [
  { href: `${SITE_URL}/solutions`, label: "Solutions" },
  { href: `${SITE_URL}/features`, label: "Features" },
  { href: `${SITE_URL}/pricing`, label: "Pricing" },
  { href: `${SITE_URL}/download`, label: "Download" },
] as const;
