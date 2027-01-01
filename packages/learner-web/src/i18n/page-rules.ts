import { getSessionCookieName } from "@zoonk/auth/cookies";
import { getBilledCountries } from "@zoonk/utils/currency";
import { DEFAULT_LOCALE, LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getVisitorLanguagePattern } from "@zoonk/utils/visitor-language";

/*
 * Which page answers an address, for an app's `next.config.ts`. The CDN reads these itself, so a page
 * that's already written is served without running any code.
 */

const OTHER_LOCALES = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

/** For a rule's `source`, such as `/:lang(${LANGUAGES})/pricing`. */
export const LANGUAGES = SUPPORTED_LOCALES.join("|");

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

/** Only a hint, since the session behind a cookie may be gone: the page a rule leads to checks it. */
export const SESSION_COOKIES = [true, false].map((secure) => ({
  key: getSessionCookieName({ secure }),
  type: "cookie" as const,
}));

/**
 * Whoever has a session has `home` for a home. Any other address that names no language is the English
 * page's, so other readers are sent to theirs. The first that matches answers.
 */
export function getPageRedirects({ home }: { home: string }) {
  const homeRedirects = SESSION_COOKIES.flatMap((session) => [
    { destination: `/:lang${home}`, has: [session], source: `/:lang(${LANGUAGES})` },
    ...OTHER_READERS.map(({ has, missing }) => ({
      destination: `/:lang${home}`,
      has: [session, ...has],
      missing,
      source: "/",
    })),
    { destination: home, has: [session], source: "/" },
  ]);

  const languageRedirects = OTHER_READERS.flatMap((reader) => [
    { ...reader, destination: "/:lang", source: "/" },
    { ...reader, destination: "/:lang/:path*", source: UNNAMED },
  ]);

  return [...homeRedirects, ...languageRedirects].map((rule) => ({ ...rule, permanent: false }));
}

/** Each rewrite reads the address the ones before it left, so an app's list starts with these. */
export const LANGUAGE_REWRITES = [
  { destination: `/${DEFAULT_LOCALE}`, source: "/" },
  { destination: `/${DEFAULT_LOCALE}/:path*`, source: UNNAMED },
];

/** For a static page per currency, by the country Vercel reads from the visitor's IP. */
export function getCountryRule(currency: string) {
  return {
    key: "x-vercel-ip-country",
    type: "header" as const,
    value: `(?:${getBilledCountries(currency).join("|")})`,
  };
}

/**
 * An address in a language that no page answers: a static page that says so in that language.
 * @lintignore Each app's `next.config.ts` reads it.
 */
export const MISSING_PAGE_REWRITE = {
  destination: "/:lang/missing",
  source: `/:lang(${LANGUAGES})/:path*`,
};

/**
 * A name with a dot that's no file of ours, such as `/wp-login.php`. Next.js would take it for a
 * language and store a page for each one somebody tries.
 * @lintignore Each app's `next.config.ts` reads it.
 */
export const MISSING_FILE_REWRITE = {
  destination: `/${DEFAULT_LOCALE}/missing`,
  source: String.raw`/:file((?!\.well-known(?:/|$))[^/]*\.[^/]*)/:rest*`,
};
