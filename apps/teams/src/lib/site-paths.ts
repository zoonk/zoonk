import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const SITE_PATHS = [
  "/",
  "/courses",
  "/required",
  "/practice",
  "/your-ai",
  "/pricing",
  "/privacy",
  "/terms",
] as const;

export type SitePath = (typeof SITE_PATHS)[number];

export type OpenPath = SitePath | typeof DOCS_PATH;

export const REQUIRED_PATH = "/required" satisfies SitePath;

/** The guides have no price and one language, so no currency's copy. */
export const DOCS_PATH = "/docs";

export const MENU_PATHS = [
  "/courses",
  "/required",
  "/practice",
  "/your-ai",
  "/pricing",
  DOCS_PATH,
] as const satisfies readonly OpenPath[];

/** Each page is also built in these currencies, under `/in/<currency>`. `page-routes.ts` serves them at the page's own address. */
export const OTHER_CURRENCIES = BILL_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY);

export function getCurrencyPath({ currency, path }: { currency: string; path: string }): string {
  return `/in/${currency}${path === "/" ? "" : path}`;
}

export const START_PATH = "/start";

export const SEE_PATH = "/start/see";

export const NEED_PARAM = "need";
