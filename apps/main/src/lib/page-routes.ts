import {
  LANGUAGES,
  LANGUAGE_REWRITES,
  getCountryRule,
  getPageRedirects,
} from "@zoonk/learner-web/i18n/page-rules";
import { PERSON_TABS } from "@zoonk/learner-web/people/person-tab-list";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { OWN_PAGE_KEY } from "./people/person-path";

/*
 * Main's own rules for which page answers an address, after the ones every app with languages has
 * (`page-rules.ts`). `proxy.ts` has only what a rule can't decide.
 */

/** @lintignore `next.config.ts` reads it. */
export const PAGE_REDIRECTS = getPageRedirects({ home: "/learn" });

const priceRewrites = BILLING_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY).map(
  (currency) => ({
    destination: `/:lang/pricing/${currency}`,
    has: [getCountryRule(currency)],
    source: `/:lang(${LANGUAGES})/pricing`,
  }),
);

/**
 * A course page in an app language other than the course's own is a copy: learners rarely open one,
 * so storing it is wasted, and it renders from a route Next never stores. The slug names the course's
 * language, as `ensureLocaleSuffix` left it ("ingles-es-2" is Spanish), and an English one names none.
 * When a renamed slug misleads this, the page is the same and only whether it's stored changes.
 */
const copyRewrites = SUPPORTED_LOCALES.map((language) => {
  const others = SUPPORTED_LOCALES.filter((locale) => locale !== language).join("|");
  const isDefault = language === DEFAULT_LOCALE;
  const named = String.raw`[^/]*-(?:${isDefault ? others : language})(?:-\d+)?`;
  const course = isDefault ? `(?!${named}(?:/|$))[^/]+` : named;

  return {
    destination: "/:lang/copy/b/:brand/c/:course",
    source: `/:lang(${others})/b/:brand/c/:course(${course})`,
  };
});

/** What the router asks for when a page's links open, which only the page people see answers. */
const ROUTER = { key: "rsc", type: "header" as const };
const GOOGLEBOT = { key: "user-agent", type: "header" as const, value: "(.*)Googlebot(.*)" };

/**
 * Readers that take a page's HTML and run nothing: crawlers and assistants, by the way they name
 * themselves, and whatever doesn't say it's a browser. They read nearly every chapter and lesson,
 * each once, so they get its words and links without the design (`(courses)/crawler`). Googlebot runs
 * scripts, and sees the page people see.
 */
const CRAWLERS = [
  {
    has: [
      {
        key: "user-agent",
        type: "header" as const,
        value:
          "(.*)(?:[Bb]ot|[Ss]pider|rawler|rowler|indexer|externalagent|externalfetcher|externalhit|-User)[/;)](.*)",
      },
    ],
    missing: [GOOGLEBOT, ROUTER],
  },
  {
    missing: [
      { key: "user-agent", type: "header" as const, value: "(.*)Mozilla/(.*)" },
      GOOGLEBOT,
      ROUTER,
    ],
  },
];

const crawlerRewrites = CRAWLERS.map((reader) => ({
  ...reader,
  destination: "/:lang/crawler/b/:brand/c/:course/ch/:rest*",
  source: `/:lang(${LANGUAGES})/b/:brand/c/:course/ch/:rest*`,
}));

/** `/page` and its tabs are the learner's own page. Any other address under it is a page of its own. */
const ownPageRewrites = [
  { destination: `/:lang/readers/${OWN_PAGE_KEY}`, source: `/:lang(${LANGUAGES})/page` },
  {
    destination: `/:lang/readers/${OWN_PAGE_KEY}/:tab/:rest*`,
    source: `/:lang(${LANGUAGES})/page/:tab(${PERSON_TABS.join("|")})/:rest*`,
  },
];

/**
 * Each reads the address the ones before it left, so the language comes first.
 * @lintignore `next.config.ts` reads it.
 */
export const PAGE_REWRITES = [
  ...LANGUAGE_REWRITES,
  ...priceRewrites,
  ...crawlerRewrites,
  ...copyRewrites,
  ...ownPageRewrites,
];
