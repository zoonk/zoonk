import {
  getContentCurrency,
  getLanguageCountry,
  getTaughtCountry,
  isCountryCode,
} from "@zoonk/utils/countries";
import { type SupportedLocale, getContentLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { COUNTRY_PACKS, type CountryPack, getRegister } from "./country-packs";
import { getPromptVarietyName } from "./prompt-language";

export type ContentPlace = {
  language: string;
  /**
   * The country the content is set in; null is the language's own country, for content learners of
   * every country share.
   */
  country: string | null;
  /** The language practiced: without a country of its own, content happens where it's spoken. */
  targetLanguage?: string | null;
};

/**
 * The one decision of which country content is set in: its own when it names one (an exam's, such
 * as DELE's Spain). Otherwise a language course, which is general, happens where its language is
 * spoken, whatever language its learners read, and other content in the country its language has
 * always been written for. Null when there's no such country.
 */
export function resolveContentCountry({
  country,
  language,
  targetLanguage,
}: ContentPlace): string | null {
  if (country && isCountryCode(country)) {
    return country;
  }

  return targetLanguage ? getTaughtCountry(targetLanguage) : getLanguageCountry(language);
}

/** The language's own country formats as the language always has; any other as the language does there. */
function getFormattingLocaleFor({ country, locale }: { country: string; locale: SupportedLocale }) {
  return country === getLanguageCountry(locale)
    ? getFormattingLocale(locale)
    : `${locale}-${country}`;
}

const SAMPLE_NUMBER = 1234.56;
const SAMPLE_DATE = new Date("2026-09-27T14:30:00Z");

function toLatexNumber(text: string): string {
  return text.replaceAll(",", "{,}").replaceAll(/[\u00A0\u202F ]/gu, String.raw`\,`);
}

function formatNumbersLine(formattingLocale: string): string {
  const number = new Intl.NumberFormat(formattingLocale).format(SAMPLE_NUMBER);
  const latex = toLatexNumber(number);

  const date = new Intl.DateTimeFormat(formattingLocale, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
    year: "numeric",
  }).format(SAMPLE_DATE);

  const clock = new Intl.DateTimeFormat(formattingLocale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });

  const hours = clock.resolvedOptions().hourCycle === "h23" ? "24-hour" : "12-hour";
  const latexNote = latex === number ? "" : ` (inside LaTeX math, ${latex})`;

  return `${number}${latexNote}; dates as ${date}; ${hours} clock (${clock.format(SAMPLE_DATE)})`;
}

function formatMoneyLine({
  country,
  formattingLocale,
}: {
  country: string;
  formattingLocale: string;
}) {
  const currency = getContentCurrency(country);

  if (!currency) {
    return null;
  }

  const name = new Intl.DisplayNames(["en"], { type: "currency" }).of(currency) ?? currency;
  const written = new Intl.NumberFormat(formattingLocale, { currency, style: "currency" });

  return `${name} (${currency}), written ${written.format(SAMPLE_NUMBER)}`;
}

const BRANDS_LINE =
  "- Brands: real companies and brands, the ones above included, appear only in their ordinary use; a failure, a bug, a complaint or a mistake happens at a made-up company with a made-up name";

function formatPackLines({
  country,
  locale,
  pack,
}: {
  country: string;
  locale: SupportedLocale;
  pack: CountryPack;
}): string[] {
  const ownWriting = pack.language === locale;
  const formattingLocale = getFormattingLocaleFor({ country, locale });
  const money = ownWriting ? pack.money : formatMoneyLine({ country, formattingLocale });
  const numbers = ownWriting ? pack.numbers : formatNumbersLine(formattingLocale);

  return [
    `- Place: ${pack.place}`,
    ...(money ? [`- Money: ${money}`] : []),
    `- Numbers, dates and units: ${numbers}; ${pack.units}`,
    `- Common first names: ${pack.names}`,
    `- Cities and places: ${pack.places}`,
    `- Everyday life: ${pack.everydayLife}`,
    `- School: ${pack.school}`,
    `- National exams: ${pack.exams}`,
  ];
}

/** Only what's known for sure of a country without a written pack: no rates, laws or names. */
function formatDerivedLines({ country, locale }: { country: string; locale: SupportedLocale }) {
  const place = getCountryName(country);
  const formattingLocale = getFormattingLocaleFor({ country, locale });
  const money = formatMoneyLine({ country, formattingLocale });

  return [
    `- Place: ${place}`,
    ...(money ? [`- Money: ${money}`] : []),
    `- Numbers, dates and units: ${formatNumbersLine(formattingLocale)}; the units people use in ${place}`,
    `- Facts: only ${place}'s own names, towns, institutions, taxes, schools and exams; when unsure whether something exists or holds in ${place}, stay general instead of guessing, and never borrow another country's`,
  ];
}

/**
 * The country content is written for when its language is written there in a variety of its own
 * ("English (Canada)"), so the text reads like it was written there. Null for the language's own
 * country and for a country that doesn't speak it, where the language keeps its own variety.
 */
function getWritingVariety({
  country,
  locale,
}: {
  country: string | null;
  locale: SupportedLocale;
}) {
  const name = country ? getPromptVarietyName({ language: locale, region: country }) : null;
  return country && name ? { code: country, name, place: getCountryName(country) } : null;
}

/**
 * Content with no country is shared by learners of every country, so its setting gives examples
 * and never a rule that changes across borders, unless the subject itself is about one country.
 */
function formatReadersLine(country: string): string {
  const place = COUNTRY_PACKS[country]?.place ?? getCountryName(country);

  return `- Readers: learners in every country share this content, so ${place} gives its examples their money, names and places, never the rules it teaches. A rule that differs between countries (a law, regulation, tax, license, benefit, deadline or public body) is taught as what most countries' rules share, and the learner finds out how it works where they are. No question, worked example or answer depends on one country's rule, and a named law, agency, form or rate appears only in passing, labeled with its country. When the course's subject itself depends on a country (personal finance, taxes, a country's law, driving, its school system or national exams), it teaches the rules of ${place}`;
}

/**
 * The country content is set in, as a default the prompts let a title or exam that names another
 * place override (the SAT is American in any language). The register is how a text addresses its
 * reader, so a scene where people talk to each other leaves it out: a stranger at work there may
 * use the polite form a reader never gets. `shared` is false for one learner's own content and for
 * text in the language practiced, set where it's spoken: neither has readers in every country.
 */
export function formatLocalContext({
  register = true,
  shared = true,
  ...place
}: ContentPlace & { register?: boolean; shared?: boolean }): string {
  const locale = getContentLocale(place.language);
  const settingCountry = resolveContentCountry(place);

  if (!locale || !settingCountry) {
    return "LOCAL_CONTEXT: none";
  }

  const pack = COUNTRY_PACKS[settingCountry];

  const lines = pack
    ? formatPackLines({ country: settingCountry, locale, pack })
    : formatDerivedLines({ country: settingCountry, locale });

  const variety = getWritingVariety({ country: place.country, locale });

  const writingLines = variety
    ? [
        `- Writing: ${variety.name}, as people in ${variety.place} write it: its spelling, words and grammar, never another country's`,
      ]
    : [];

  const registerLines = register ? [`- Register: ${getRegister({ locale, variety })}`] : [];
  const everyCountry = shared && !place.country && !place.targetLanguage;
  const readersLines = everyCountry ? [formatReadersLine(settingCountry)] : [];

  return [
    "LOCAL_CONTEXT:",
    ...lines,
    ...readersLines,
    ...writingLines,
    ...registerLines,
    BRANDS_LINE,
  ].join("\n");
}

const MONEY_EXAMPLE = 2400;

/** How text in this language writes this country's money, with cents and without. */
export function formatMoneyForms(place: ContentPlace): string | null {
  const locale = getContentLocale(place.language);
  const country = resolveContentCountry(place);
  const currency = country ? getContentCurrency(country) : null;

  if (!locale || !country || !currency) {
    return null;
  }

  const formattingLocale = getFormattingLocaleFor({ country, locale });
  const withCents = new Intl.NumberFormat(formattingLocale, { currency, style: "currency" });

  const whole = new Intl.NumberFormat(formattingLocale, {
    currency,
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
    style: "currency",
  });

  const forms = new Set([withCents.format(MONEY_EXAMPLE), whole.format(MONEY_EXAMPLE)]);
  return [...forms].join(" or ");
}

export function formatMoneyContext(place: ContentPlace): string {
  return `MONEY: ${formatMoneyForms(place) ?? "none"}`;
}

/** A country's name as prompts read it, in English like the rest of their inputs. */
export function getCountryName(country: string): string {
  return new Intl.DisplayNames(["en"], { type: "region" }).of(country) ?? country;
}
