import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

/** Every public page, by its address in English. */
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

/** What the header and the footer may say is open. */
export type OpenPath = SitePath | typeof DOCS_PATH;

/** The laws on training at work, and the folder of each one's own page. */
export const REQUIRED_PATH = "/required" satisfies SitePath;

/** The guides for a company's own AI. They have no price and one language, so no currency's copy. */
export const DOCS_PATH = "/docs";

/** The pages in the header and the phone's menu. */
export const MENU_PATHS = [
  "/courses",
  "/required",
  "/practice",
  "/your-ai",
  "/pricing",
  DOCS_PATH,
] as const satisfies readonly OpenPath[];

/** Each page is also built in these currencies, under `/in/<currency>`. The proxy serves them at the page's own address. */
export const OTHER_CURRENCIES = BILL_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY);

export function getCurrencyPath({ currency, path }: { currency: string; path: string }): string {
  return `/in/${currency}${path === "/" ? "" : path}`;
}

/** Where a visitor sees what their team would get, before any account. */
export const START_PATH = "/start";

/** Reads a sentence sent by a form and opens what it asks for. */
export const SEE_PATH = "/start/see";

/** What they said their team needs. */
export const NEED_PARAM = "need";
