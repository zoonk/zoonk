import { getLanguageFlagCode } from "./language-flags";
import { getContentLocale } from "./locale";

/**
 * Every ISO 3166-1 alpha-2 country and the currency its everyday prices are written in, for
 * content (a lesson's prices), never billing (`currency.ts`). Kosovo's XK isn't ISO's, but every
 * CLDR locale names it and its people need a country to pick. Null: no currency of its own.
 */
const CONTENT_CURRENCIES: Readonly<Record<string, string | null>> = {
  AD: "EUR",
  AE: "AED",
  AF: "AFN",
  AG: "XCD",
  AI: "XCD",
  AL: "ALL",
  AM: "AMD",
  AO: "AOA",
  AQ: null,
  AR: "ARS",
  AS: "USD",
  AT: "EUR",
  AU: "AUD",
  AW: "AWG",
  AX: "EUR",
  AZ: "AZN",
  BA: "BAM",
  BB: "BBD",
  BD: "BDT",
  BE: "EUR",
  BF: "XOF",
  BG: "EUR",
  BH: "BHD",
  BI: "BIF",
  BJ: "XOF",
  BL: "EUR",
  BM: "BMD",
  BN: "BND",
  BO: "BOB",
  BQ: "USD",
  BR: "BRL",
  BS: "BSD",
  BT: "BTN",
  BV: "NOK",
  BW: "BWP",
  BY: "BYN",
  BZ: "BZD",
  CA: "CAD",
  CC: "AUD",
  CD: "CDF",
  CF: "XAF",
  CG: "XAF",
  CH: "CHF",
  CI: "XOF",
  CK: "NZD",
  CL: "CLP",
  CM: "XAF",
  CN: "CNY",
  CO: "COP",
  CR: "CRC",
  CU: "CUP",
  CV: "CVE",
  CW: "XCG",
  CX: "AUD",
  CY: "EUR",
  CZ: "CZK",
  DE: "EUR",
  DJ: "DJF",
  DK: "DKK",
  DM: "XCD",
  DO: "DOP",
  DZ: "DZD",
  EC: "USD",
  EE: "EUR",
  EG: "EGP",
  EH: "MAD",
  ER: "ERN",
  ES: "EUR",
  ET: "ETB",
  FI: "EUR",
  FJ: "FJD",
  FK: "FKP",
  FM: "USD",
  FO: "DKK",
  FR: "EUR",
  GA: "XAF",
  GB: "GBP",
  GD: "XCD",
  GE: "GEL",
  GF: "EUR",
  GG: "GBP",
  GH: "GHS",
  GI: "GIP",
  GL: "DKK",
  GM: "GMD",
  GN: "GNF",
  GP: "EUR",
  GQ: "XAF",
  GR: "EUR",
  GS: "GBP",
  GT: "GTQ",
  GU: "USD",
  GW: "XOF",
  GY: "GYD",
  HK: "HKD",
  HM: "AUD",
  HN: "HNL",
  HR: "EUR",
  HT: "HTG",
  HU: "HUF",
  ID: "IDR",
  IE: "EUR",
  IL: "ILS",
  IM: "GBP",
  IN: "INR",
  IO: "USD",
  IQ: "IQD",
  IR: "IRR",
  IS: "ISK",
  IT: "EUR",
  JE: "GBP",
  JM: "JMD",
  JO: "JOD",
  JP: "JPY",
  KE: "KES",
  KG: "KGS",
  KH: "KHR",
  KI: "AUD",
  KM: "KMF",
  KN: "XCD",
  KP: "KPW",
  KR: "KRW",
  KW: "KWD",
  KY: "KYD",
  KZ: "KZT",
  LA: "LAK",
  LB: "LBP",
  LC: "XCD",
  LI: "CHF",
  LK: "LKR",
  LR: "LRD",
  LS: "LSL",
  LT: "EUR",
  LU: "EUR",
  LV: "EUR",
  LY: "LYD",
  MA: "MAD",
  MC: "EUR",
  MD: "MDL",
  ME: "EUR",
  MF: "EUR",
  MG: "MGA",
  MH: "USD",
  MK: "MKD",
  ML: "XOF",
  MM: "MMK",
  MN: "MNT",
  MO: "MOP",
  MP: "USD",
  MQ: "EUR",
  MR: "MRU",
  MS: "XCD",
  MT: "EUR",
  MU: "MUR",
  MV: "MVR",
  MW: "MWK",
  MX: "MXN",
  MY: "MYR",
  MZ: "MZN",
  NA: "NAD",
  NC: "XPF",
  NE: "XOF",
  NF: "AUD",
  NG: "NGN",
  NI: "NIO",
  NL: "EUR",
  NO: "NOK",
  NP: "NPR",
  NR: "AUD",
  NU: "NZD",
  NZ: "NZD",
  OM: "OMR",
  PA: "USD",
  PE: "PEN",
  PF: "XPF",
  PG: "PGK",
  PH: "PHP",
  PK: "PKR",
  PL: "PLN",
  PM: "EUR",
  PN: "NZD",
  PR: "USD",
  PS: "ILS",
  PT: "EUR",
  PW: "USD",
  PY: "PYG",
  QA: "QAR",
  RE: "EUR",
  RO: "RON",
  RS: "RSD",
  RU: "RUB",
  RW: "RWF",
  SA: "SAR",
  SB: "SBD",
  SC: "SCR",
  SD: "SDG",
  SE: "SEK",
  SG: "SGD",
  SH: "SHP",
  SI: "EUR",
  SJ: "NOK",
  SK: "EUR",
  SL: "SLE",
  SM: "EUR",
  SN: "XOF",
  SO: "SOS",
  SR: "SRD",
  SS: "SSP",
  ST: "STN",
  SV: "USD",
  SX: "XCG",
  SY: "SYP",
  SZ: "SZL",
  TC: "USD",
  TD: "XAF",
  TF: "EUR",
  TG: "XOF",
  TH: "THB",
  TJ: "TJS",
  TK: "NZD",
  TL: "USD",
  TM: "TMT",
  TN: "TND",
  TO: "TOP",
  TR: "TRY",
  TT: "TTD",
  TV: "AUD",
  TW: "TWD",
  TZ: "TZS",
  UA: "UAH",
  UG: "UGX",
  UM: "USD",
  US: "USD",
  UY: "UYU",
  UZ: "UZS",
  VA: "EUR",
  VC: "XCD",
  VE: "VES",
  VG: "USD",
  VI: "USD",
  VN: "VND",
  VU: "VUV",
  WF: "XPF",
  WS: "WST",
  XK: "EUR",
  YE: "YER",
  YT: "EUR",
  ZA: "ZAR",
  ZM: "ZMW",
  ZW: "ZWG",
};

const COUNTRY_CODES: readonly string[] = Object.keys(CONTENT_CURRENCIES);

/** What an exam, a research topic or a source that fits every country is stored under. */
export const ANY_COUNTRY = "ZZ";

export type CountryChoice = { code: string; name: string };

export function isCountryCode(code: string): boolean {
  return Object.hasOwn(CONTENT_CURRENCIES, code);
}

/**
 * Where a language's own lessons happen: the country whose flag it shows and whose variety they
 * teach, so a Polish course prices things in złoty whatever language its learners read. A region's
 * flag counts as its country (Catalan's is Spain); null for a language taught for no one country.
 */
export function getTaughtCountry(language: string): string | null {
  const country = getLanguageFlagCode(language)?.split("-")[0]?.toUpperCase();
  return country && isCountryCode(country) ? country : null;
}

/**
 * The country content in this language is written for when nothing names another: the one whose
 * flag the language shows, the same country its lessons' variety comes from. Null for a language
 * the app doesn't write content in.
 */
export function getLanguageCountry(language: string): string | null {
  const locale = getContentLocale(language);
  return locale ? getTaughtCountry(locale) : null;
}

export function getContentCurrency(country: string): string | null {
  return isCountryCode(country) ? (CONTENT_CURRENCIES[country] ?? null) : null;
}

export function getCountryName({
  country,
  userLanguage,
}: {
  country: string;
  userLanguage: string;
}): string {
  return new Intl.DisplayNames([userLanguage], { type: "region" }).of(country) ?? country;
}

/** `first` codes lead in their order; the rest follow by name in the learner's language. */
export function getCountryChoices({
  first = [],
  userLanguage,
}: {
  first?: readonly string[];
  userLanguage: string;
}): CountryChoice[] {
  const names = new Intl.DisplayNames([userLanguage], { type: "region" });
  const collator = new Intl.Collator(userLanguage);
  const leading = [...new Set(first)].filter((code) => isCountryCode(code));
  const toChoice = (code: string) => ({ code, name: names.of(code) ?? code });

  const rest = COUNTRY_CODES.filter((code) => !leading.includes(code))
    .map((code) => toChoice(code))
    .toSorted((a, b) => collator.compare(a.name, b.name));

  return [...leading.map((code) => toChoice(code)), ...rest];
}
