import { getSessionCookieName } from "@zoonk/auth/cookies";
import { PERSON_TABS } from "@zoonk/learner-web/people/person-tab-list";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY, getBilledCountries } from "@zoonk/utils/currency";
import { DEFAULT_LOCALE, LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getVisitorLanguagePattern } from "@zoonk/utils/visitor-language";
import { OWN_PAGE_KEY } from "./people/person-path";

/*
 * Which page answers an address, for `next.config.ts`. The CDN reads these itself, so a page that's
 * already written is served without running any code. `proxy.ts` has only what a rule can't decide.
 */

const OTHER_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
const LANGUAGES = SUPPORTED_LOCALES.join("|");

/** Not a page: the API, sign-in's returns, what Next.js, Vercel and PostHog serve, and files. */
const NOT_A_PAGE = String.raw`(?:api|v1)(?:/|$)|auth/apple|auth/callback|_next|_vercel|\.well-known/workflow|149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3|.*\..*`;

/** A page's address that names no language, past the home page's. */
const UNNAMED = `/:path((?!(?:${LANGUAGES})(?:/|$)|${NOT_A_PAGE}).+)`;

/** Who reads in another language than English: the one they saved, or else their browser's. */
const OTHER_READERS = [
  {
    has: [
      { key: LOCALE_COOKIE, type: "cookie" as const, value: `(?<lang>${OTHER_LOCALES.join("|")})` },
    ],
  },
  {
    has: [
      {
        key: "accept-language",
        type: "header" as const,
        value: getVisitorLanguagePattern(OTHER_LOCALES),
      },
    ],
    missing: [{ key: LOCALE_COOKIE, type: "cookie" as const, value: `(?:${LANGUAGES})` }],
  },
];

/** Whoever has a session has Learn for a home. The cookie is only a hint: Learn checks the session. */
const homeRedirects = [true, false]
  .map((secure) => ({ key: getSessionCookieName({ secure }), type: "cookie" as const }))
  .flatMap((session) => [
    { destination: "/:lang/learn", has: [session], source: `/:lang(${LANGUAGES})` },
    ...OTHER_READERS.map(({ has, missing }) => ({
      destination: "/:lang/learn",
      has: [session, ...has],
      missing,
      source: "/",
    })),
    { destination: "/learn", has: [session], source: "/" },
  ]);

/** An address that names no language is the English page's, so other readers are sent to theirs. */
const languageRedirects = OTHER_READERS.flatMap((reader) => [
  { ...reader, destination: "/:lang", source: "/" },
  { ...reader, destination: "/:lang/:path*", source: UNNAMED },
]);

/**
 * The first that matches answers.
 * @lintignore `next.config.ts` reads it.
 */
export const PAGE_REDIRECTS = [...homeRedirects, ...languageRedirects].map((rule) => ({
  ...rule,
  permanent: false,
}));

const languageRewrites = [
  { destination: `/${DEFAULT_LOCALE}`, source: "/" },
  { destination: `/${DEFAULT_LOCALE}/:path*`, source: UNNAMED },
];

/** A static page per currency, by the country Vercel reads from the visitor's IP. */
const priceRewrites = BILLING_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY).map(
  (currency) => ({
    destination: `/:lang/pricing/${currency}`,
    has: [
      {
        key: "x-vercel-ip-country",
        type: "header" as const,
        value: `(?:${getBilledCountries(currency).join("|")})`,
      },
    ],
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
  ...languageRewrites,
  ...priceRewrites,
  ...crawlerRewrites,
  ...copyRewrites,
  ...ownPageRewrites,
];

/**
 * An address in a language that no page answers: a static page that says so in that language.
 * @lintignore `next.config.ts` reads it.
 */
export const MISSING_PAGE_REWRITE = {
  destination: "/:lang/missing",
  source: `/:lang(${LANGUAGES})/:path*`,
};

/**
 * A name with a dot that's no file of ours, such as `/wp-login.php`. Next.js would take it for a
 * language and store a page for each one somebody tries.
 * @lintignore `next.config.ts` reads it.
 */
export const MISSING_FILE_REWRITE = {
  destination: `/${DEFAULT_LOCALE}/missing`,
  source: String.raw`/:file((?!\.well-known(?:/|$))[^/]*\.[^/]*)/:rest*`,
};
