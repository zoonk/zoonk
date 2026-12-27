import { PRICES } from "@zoonk/core/schools/billing/prices";
import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";

/** The prices in every currency, since the page shows the reader's own. */
const getPriceFacts = () =>
  Object.fromEntries(
    Object.entries(PRICES).map(([currency, { school, schoolAndLessons }]) => [
      `price ${currency}`,
      `School ${school}, School and lessons ${schoolAndLessons}, for each student each month`,
    ]),
  );

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [
    {
      pages: [
        { facts: getPriceFacts, path: "/" },
        { path: "/features" },
        { path: "/features/teachers" },
        { path: "/features/students" },
        { path: "/features/families" },
        { path: "/features/principals" },
        { facts: getPriceFacts, path: "/pricing" },
        { path: "/towns" },
        { path: "/safety" },
        { path: "/contact" },
      ],
      title: "Pages",
    },
  ],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk for Schools",
  starts: [],
  url: SCHOOLS_URL,
  without: [
    // Each code's page is found by its own address, in the sitemap.
    "/codes",
    "/today",
    // A page's copy in another currency, served at the page's address. The page itself gives every price here.
    ...Object.keys(PRICES).flatMap((currency) => [`/home/${currency}`, `/pricing/${currency}`]),
  ],
};
