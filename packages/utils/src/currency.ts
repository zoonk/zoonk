import { getFormattingLocale } from "./locale";

const COUNTRY_CURRENCY: Readonly<Record<string, string>> = {
  AD: "eur",
  AT: "eur",
  AU: "aud",
  BE: "eur",
  BG: "eur",
  BR: "brl",
  CA: "cad",
  CH: "chf",
  CL: "clp",
  CY: "eur",
  DE: "eur",
  DK: "dkk",
  EE: "eur",
  ES: "eur",
  FI: "eur",
  FR: "eur",
  GB: "gbp",
  GR: "eur",
  HK: "hkd",
  HR: "eur",
  HU: "huf",
  IE: "eur",
  IL: "ils",
  IN: "inr",
  IS: "isk",
  IT: "eur",
  JP: "jpy",
  KR: "krw",
  LT: "eur",
  LU: "eur",
  LV: "eur",
  MC: "eur",
  ME: "eur",
  MT: "eur",
  MX: "mxn",
  NL: "eur",
  NO: "nok",
  NZ: "nzd",
  PL: "pln",
  PT: "eur",
  SE: "sek",
  SG: "sgd",
  SI: "eur",
  SK: "eur",
  SM: "eur",
  TR: "try",
  US: "usd",
  UY: "uyu",
  VA: "eur",
  XK: "eur",
};

export type PriceInfo = { amount: number; currency: string };

export const DEFAULT_CURRENCY = "usd";

export const BILLING_CURRENCIES: readonly string[] = [
  ...new Set([DEFAULT_CURRENCY, ...Object.values(COUNTRY_CURRENCY)]),
];

export function countryToCurrency(countryCode: string): string {
  return COUNTRY_CURRENCY[countryCode.toUpperCase()] ?? DEFAULT_CURRENCY;
}

export function getBilledCountries(currency: string): string[] {
  return Object.keys(COUNTRY_CURRENCY).filter((country) => countryToCurrency(country) === currency);
}

/** Every browser we support lists a country's time zones; the compiler's types don't yet. */
type CountryLocale = Intl.Locale & { getTimeZones?: () => string[] | undefined };

function isInCountry({ country, timeZone }: { country: string; timeZone: string }): boolean {
  const locale: CountryLocale = new Intl.Locale(`und-${country}`);
  return locale.getTimeZones?.()?.includes(timeZone) ?? false;
}

/**
 * What a page that is the same for everyone bills a visitor in, from their device's own clock. The
 * pricing page reads their country instead, and is right when the two disagree.
 */
export function timeZoneToCurrency(timeZone: string): string {
  const country = Object.keys(COUNTRY_CURRENCY).find((code) =>
    isInCountry({ country: code, timeZone }),
  );

  return country ? countryToCurrency(country) : DEFAULT_CURRENCY;
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

const CENTS = 2;

/** Stripe counts most currencies in cents; a zero-decimal currency, such as yen, in whole units. */
export function getMinorDigits(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toLowerCase()) ? 0 : CENTS;
}

export function toMajorUnits({ amount, currency }: PriceInfo): number {
  return amount / 10 ** getMinorDigits(currency);
}

function getNarrowSymbol(currency: string, locale: string): string | undefined {
  return new Intl.NumberFormat(locale, {
    currency,
    currencyDisplay: "narrowSymbol",
    style: "currency",
  })
    .formatToParts(0)
    .find((part) => part.type === "currency")?.value;
}

/** A narrow symbol another billing currency shares, such as "$" or "kr", would hide which one is charged. */
function getCurrencyDisplay(currency: string, locale: string): "narrowSymbol" | "symbol" {
  const narrow = getNarrowSymbol(currency, locale);

  const shared = BILLING_CURRENCIES.some(
    (other) => other.toUpperCase() !== currency && getNarrowSymbol(other, locale) === narrow,
  );

  return shared ? "symbol" : "narrowSymbol";
}

/** An amount in the currency's own units, such as reais, its cents only when it has some. */
export function formatMoney(value: number, currency: string, locale = "en-US"): string {
  const fractionDigits = Number.isInteger(value) ? 0 : 2;
  const code = currency.toUpperCase();
  const formattingLocale = getFormattingLocale(locale);

  return new Intl.NumberFormat(formattingLocale, {
    currency: code,
    currencyDisplay: getCurrencyDisplay(code, formattingLocale),
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
    style: "currency",
  }).format(value);
}

/** A price as Stripe counts it. */
export function formatPrice(amount: number, currency: string, locale = "en-US"): string {
  return formatMoney(toMajorUnits({ amount, currency }), currency, locale);
}
