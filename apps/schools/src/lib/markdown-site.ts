import { LARGE_SCHOOL, PRICES } from "@zoonk/core/schools/billing/prices";
import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";

/** Every place's prices, since the page shows the first and the rest are behind its menu. */
const getPriceFacts = () => ({
  ...Object.fromEntries(
    Object.entries(PRICES).map(([place, { currency, schoolAndLessons, school, smallestBill }]) => [
      `price ${place}`,
      `${currency.toUpperCase()}: School ${school}, School and lessons ${schoolAndLessons}, for each student each year; smallest bill ${smallestBill} a year`,
    ]),
  ),
  discount: `School and lessons is a third off from ${LARGE_SCHOOL} students, except br-public`,
});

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
      ],
      title: "Pages",
    },
  ],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk for Schools",
  starts: [],
  url: SCHOOLS_URL,
  // Each code's page is found by its own address, in the sitemap.
  without: ["/codes", "/today"],
};
