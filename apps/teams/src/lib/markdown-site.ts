import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { type MarkdownPage, type MarkdownSite } from "@zoonk/page-markdown/site";
import { getDocPath } from "@zoonk/ui/lib/site-docs";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { TEAMS_URL } from "@zoonk/utils/url";
import { DOC_SLUGS } from "../docs/slugs";
import { getLawLocales, getLawPath } from "./laws";
import { OTHER_CURRENCIES, SITE_PATHS, START_PATH, getCurrencyPath } from "./site-paths";

const CENTS = 100;

/** Prices follow the visitor's country, and an agent may be asking for someone in another one. */
function getPriceFacts(currency: BillCurrency): MarkdownPage["facts"] {
  return () => ({
    currency: currency.toUpperCase(),
    ...Object.fromEntries(
      Object.entries(TEAM_PRICES).map(([code, { call, chat, lesson, person, translation }]) => [
        `prices ${code}`,
        `${code.toUpperCase()}: ${person / CENTS} a month for each person; about ${lesson / CENTS} a new lesson, ${translation / CENTS} the same one in another language, ${call / CENTS} a 4-minute practice call, ${chat / CENTS} a practice chat`,
      ]),
    ),
  });
}

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [
    {
      pages: [
        ...SITE_PATHS.map((path) => ({ facts: getPriceFacts("usd"), path })),
        ...OTHER_CURRENCIES.flatMap((currency) =>
          SITE_PATHS.map((path) => ({
            facts: getPriceFacts(currency),
            path: getCurrencyPath({ currency, path }),
            variantOf: path,
          })),
        ),
      ],
      title: "Pages",
    },
    {
      pages: lawCards.map((card) => ({
        facts: () => ({ "read on": card.texts[0]?.readOn ?? "" }),
        locales: getLawLocales(card),
        path: getLawPath(card),
      })),
      title: "What the law asks",
    },
    {
      // copied-on-purpose: each site lists its own docs, by addresses only it knows.
      links: [{ title: "OpenAPI document", url: `${TEAMS_URL}/docs/openapi.json` }],
      pages: DOC_SLUGS.map((slug) => ({
        file: `/docs/${slug}.md`,
        oneLanguage: true,
        path: getDocPath(slug),
      })),
      title: "Docs",
    },
  ],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk for Teams",
  starts: [START_PATH],
  url: TEAMS_URL,
  without: [],
};
