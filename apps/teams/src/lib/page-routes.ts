import {
  LANGUAGES,
  LANGUAGE_REWRITES,
  SESSION_COOKIES,
  getCountryRule,
  getPageRedirects,
} from "@zoonk/learner-web/i18n/page-rules";
import { MY_COMPANY_PATH } from "./company-paths";
import { getLawRedirects } from "./laws";
import { OTHER_CURRENCIES, SITE_PATHS, getCurrencyPath } from "./site-paths";

/*
 * Teams' own rules for which page answers an address, after the ones every app with languages has
 * (`page-rules.ts`). They decide all of it, so this app has no `proxy.ts`.
 */

/** @lintignore `next.config.ts` reads it. */
export const PAGE_REDIRECTS = [
  ...getLawRedirects(),
  ...getPageRedirects({ home: MY_COMPANY_PATH }),
];

const currencyRewrites = OTHER_CURRENCIES.flatMap((currency) =>
  SITE_PATHS.map((path) => ({
    destination: `/:lang${getCurrencyPath({ currency, path })}`,
    has: [getCountryRule(currency)],
    source: `/:lang(${LANGUAGES})${path === "/" ? "" : path}`,
  })),
);

/**
 * A company's page for a browser with no session asks to log in, at the page's own address. `/c` alone
 * leads to somebody's own company and answers for itself, and so does what a button sends.
 */
const signedOutRewrite = {
  destination: "/:lang/signed-out",
  missing: [...SESSION_COOKIES, { key: "next-action", type: "header" as const }],
  source: `/:lang(${LANGUAGES})${MY_COMPANY_PATH}/:path+`,
};

/** @lintignore `next.config.ts` reads it. */
export const PAGE_REWRITES = [...LANGUAGE_REWRITES, ...currencyRewrites, signedOutRewrite];
