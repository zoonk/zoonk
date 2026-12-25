import { type MarkdownPage, type MarkdownSite } from "@zoonk/page-markdown/site";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { APP_STORE_URL, BLOG_URL, BRANDS_URL, GOOGLE_PLAY_URL, SITE_URL } from "@zoonk/utils/url";
import { FEATURE_SLUGS, SOLUTION_SLUGS, getFeatureHref, getSolutionHref } from "./marketing-pages";

const OTHER_CURRENCIES = BILLING_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY);
const currencyNames = new Intl.DisplayNames("en", { type: "currency" });

/** The page shows an amount and its sign, and never says that another country sees another price. */
function getPriceFacts(currency: string) {
  const code = currency.toUpperCase();
  const others = OTHER_CURRENCIES.join(", ");

  return (pageUrl: string) => ({
    currency: code,
    prices: `Prices differ by country. These are in ${code} (${currencyNames.of(code) ?? code}). For another currency, open ${pageUrl}/<code>.md with one of these codes: ${others}. For US dollars, open ${pageUrl}.md.`,
  });
}

const PRICING: MarkdownPage[] = [
  { facts: getPriceFacts(DEFAULT_CURRENCY), path: "/pricing" },
  ...OTHER_CURRENCIES.map((currency) => ({
    facts: getPriceFacts(currency),
    path: `/pricing/${currency}`,
    variantOf: "/pricing",
  })),
];

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [
    { pages: [{ path: "/" }, ...PRICING], title: "Pages" },
    {
      pages: ["/solutions", ...SOLUTION_SLUGS.map((slug) => getSolutionHref(slug))].map((path) => ({
        path,
      })),
      title: "Who it's for",
    },
    {
      pages: ["/features", ...FEATURE_SLUGS.map((slug) => getFeatureHref(slug))].map((path) => ({
        path,
      })),
      title: "What it does",
    },
    {
      links: [
        {
          note: "for a company that wants to teach people to use its products",
          title: "Zoonk for Brands",
          url: `${BRANDS_URL}/llms.txt`,
        },
      ],
      pages: [
        {
          // The list changes between releases, and a company that leaves must leave every copy of it.
          facts: (pageUrl) => ({
            companies: `They change often, so the list is only on ${pageUrl}`,
          }),
          path: "/brands",
        },
      ],
      title: "Companies",
    },
    {
      links: [
        { title: "Zoonk for iPhone and iPad", url: APP_STORE_URL },
        { title: "Zoonk for Android", url: GOOGLE_PLAY_URL },
        { note: "news and release notes", title: "Zoonk Blog", url: `${BLOG_URL}/llms.txt` },
      ],
      pages: [{ path: "/download" }],
      title: "Apps and news",
    },
    {
      pages: [
        { path: "/terms" },
        { path: "/privacy" },
        { oneLanguage: true, path: "/commercial-disclosure" },
      ],
      title: "Optional",
    },
  ],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk",
  starts: ["/start"],
  url: SITE_URL,
  without: ["/b", "/courses"],
};
