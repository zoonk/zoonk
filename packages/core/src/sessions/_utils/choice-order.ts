import { getFormattingLocale } from "@zoonk/utils/locale";
import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { getShownOrder } from "./shown-order";

type Value = { unit: string; value: number };

const AMOUNT =
  /^(?<sign>[+−-]?)(?<currency>[A-Z]{0,3}\p{Sc}|[A-Z]{3}\s)?\s*(?<number>[+−-]?(?:\d[\d.,\s]*\d|\d|[.,]\d+))\s*(?<unit>[%‰\p{Sc}]|°?[\p{L}]+)?$/u;

const APPROXIMATE =
  /^(?:(?:about|around|approximately|aproximadamente|cerca de|unos|environ|etwa|circa)\s+|[~≈約]\s*)/iu;

const ENGLISH_SCALES = ["thousand", "million", "billion", "trillion"];

function amount(text: string, locale: string): Value | null {
  const plain = text.replace(APPROXIMATE, "");
  const split = plain.lastIndexOf(" ");

  const scale =
    locale.startsWith("en") && split > 0
      ? ENGLISH_SCALES.indexOf(plain.slice(split + 1).toLowerCase()) + 1
      : 0;

  const number = scale > 0 ? plain.slice(0, split).replace(/^(?:a|one)$/iu, "1") : plain;
  const parts = AMOUNT.exec(number)?.groups;

  if (!parts?.number || /\d\s+(?!\d{3}(?:\D|$))/u.test(parts.number)) {
    return null;
  }

  const value = parseLocalizedNumber({ locale, text: (parts.sign ?? "") + parts.number });

  const unit = (parts.unit ?? "")
    .replace(/^d[oó]lar(?:es)?$/iu, "dólar")
    .replace(/^dollars$/iu, "dollar");

  return value === null
    ? null
    : { unit: `amount:${parts.currency?.trim() ?? ""}:${unit}`, value: value * 1000 ** scale };
}

function calendarDay(year: number, month: number, day: number): Value | null {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);

  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? { unit: "date", value: date.getTime() }
    : null;
}

function dateValue(text: string, locale: string): Value | null {
  const iso =
    /^(?<year>\d{4})(?<separator>[-/.])(?<month>\d{1,2})\k<separator>(?<day>\d{1,2})$/u.exec(
      text,
    )?.groups;

  if (iso) {
    return calendarDay(Number(iso.year), Number(iso.month), Number(iso.day));
  }

  const local =
    /^(?<first>\d{1,2})(?<separator>[-/.])(?<second>\d{1,2})\k<separator>(?<year>\d{4})$/u.exec(
      text,
    )?.groups;

  if (local) {
    const first = new Intl.DateTimeFormat(locale).formatToParts(0)[0]?.type;
    const [a, b] = [Number(local.first), Number(local.second)];

    return first === "month"
      ? calendarDay(Number(local.year), a, b)
      : calendarDay(Number(local.year), b, a);
  }

  const named =
    /^(?:(?<before>\d{1,2})\s+(?:de )?)?(?<name>\p{L}+)\.?(?:\s+(?<after>\d{1,2}),?)?\s+(?:de )?(?<year>\d{4})$/iu.exec(
      text,
    )?.groups;

  if (!named?.name || (named.before && named.after)) {
    return null;
  }

  const day = named.before ?? named.after;
  const month = monthNames(locale).get(named.name.toLowerCase());
  return month ? calendarDay(Number(named.year), month, Number(day ?? 1)) : null;
}

const REFERENCE_YEAR = 2000;

function monthNames(locale: string) {
  const names = new Map<string, number>();

  for (const month of ["short", "long"] as const) {
    const format = new Intl.DateTimeFormat(locale, { month, timeZone: "UTC" });

    for (let index = 0; index < 12; index += 1) {
      names.set(
        format.format(Date.UTC(REFERENCE_YEAR, index)).toLowerCase().replace(/\.$/u, ""),
        index + 1,
      );
    }
  }

  return names;
}

function readValue(text: string, locale: string) {
  const plain = text.trim().replace(/^\$(?<math>.+)\$$/u, "$<math>");
  return dateValue(plain, locale) ?? amount(plain, locale);
}

type Choice = string | { text: string } | { word: string };
type Showing<T> = { items: readonly T[]; language: string; seed?: string; sortsOptions?: boolean };

function label(choice: Choice) {
  if (typeof choice === "string") {
    return choice;
  }

  return "text" in choice ? choice.text : choice.word;
}

/** A public opener has no sitting seed. Its ordinary text stays where the visitor picked it. */
export function choiceIndexes({
  items,
  language,
  seed,
  sortsOptions = true,
}: Showing<Choice>): number[] {
  const locale = getFormattingLocale(language);
  const values = sortsOptions ? items.map((item) => readValue(label(item), locale)) : [];
  const indexes = items.map((_, index) => index);

  if (values[0] && values.every((entry) => entry?.unit === values[0]?.unit)) {
    return indexes.toSorted((a, b) => (values[a]?.value ?? 0) - (values[b]?.value ?? 0));
  }

  return seed === undefined ? indexes : getShownOrder({ count: items.length, seed });
}

export function showChoices<T extends Choice>(showing: Showing<T>): T[] {
  return choiceIndexes(showing).flatMap((index) => showing.items[index] ?? []);
}

const PICTURE_LABEL = /^(?<prefix>\p{L}[\p{L}\p{M} ]*?)(?<label>\d+|(?<= )[A-H])(?:[.:)–—-]|$)/u;

/** Lesson answers name an option by ID. Index-based attempts must keep their original shuffle. */
export function showLessonChoices<T extends { id: string; text: string }>(
  showing: Showing<T>,
): T[] {
  const labels = showing.items.flatMap((item) => {
    const match = PICTURE_LABEL.exec(item.text.replaceAll(/[*_]/gu, "").trim())?.groups;
    return match?.label ? [{ item, label: match.label, prefix: match.prefix }] : [];
  });

  const first = labels[0];

  if (!first || labels.length < 2 || labels.some(({ prefix }) => prefix !== first.prefix)) {
    return showChoices(showing);
  }

  const byLabel = new Map(labels.map((entry) => [entry.label, entry.item]));
  const letters = byLabel.has("A");

  const pictures = labels.map((_, index) =>
    byLabel.get(letters ? "ABCDEFGH".charAt(index) : String(index + 1)),
  );

  if (!pictures.every((item) => item !== undefined)) {
    return showChoices(showing);
  }

  const others = showing.items.filter((item) => !pictures.includes(item));

  return others.length > 0
    ? [...pictures, ...showChoices({ ...showing, items: others })]
    : pictures;
}
