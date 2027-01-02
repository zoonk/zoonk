import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { formatPrice } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { listPricedCurrencies } from "./price-currency";

/** The prices in every currency, since the page shows the reader's own. Only the build that writes them needs Stripe. */
async function getPriceFacts() {
  const { readPrices } = await import("@zoonk/core/schools/billing/read-prices");

  return Object.fromEntries(
    Object.entries(await readPrices()).map(([currency, { school, schoolAndLessons }]) => [
      `price ${currency}`,
      `School ${formatPrice(school, currency)}, School and lessons ${formatPrice(schoolAndLessons, currency)}, for each student each month`,
    ]),
  );
}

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
        { path: "/duolingo-for-schools" },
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
    ...listPricedCurrencies().flatMap((currency) => [`/home/${currency}`, `/pricing/${currency}`]),
  ],
};
