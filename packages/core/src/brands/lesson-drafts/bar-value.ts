import { MAX_FRACTION_DIGITS, parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { formatWithUnit, splitMoneyUnit } from "@zoonk/utils/math-answer";

type BarValue = { number: number; unit: string };

/** “-$5”, “.5%”, “R$ 45 per month”: a sign, a currency, the number and what follows it. */
const VALUE =
  /^(?<sign>[+\-\u2212]?)(?<before>[^\d.,+\-\u2212]*)(?<digits>[+\-\u2212]?[.,]?\d(?:[\d.,\s]*\d)?)(?<after>.*)$/su;

const NO_BREAK_SPACES = /[\u00A0\u202F]/gu;

/** Null for what a bar can't show as it was typed, such as “<1%”: only money goes before a number. */
export function readBarValue({
  language,
  value,
}: {
  language: string;
  value: string;
}): BarValue | null {
  const {
    after = "",
    before = "",
    digits = "",
    sign = "",
  } = VALUE.exec(value.trim())?.groups ?? {};

  const [currency, rest] = [before.trim(), after.trim()];
  const number = parseLocalizedNumber({ locale: language, text: `${sign}${digits}` });

  if (number === null || (currency && !splitMoneyUnit(currency))) {
    return null;
  }

  return { number, unit: [currency, rest].filter(Boolean).join(" ") };
}

/** Every digit someone typed, as the page shows it. */
export function writeBarValue({ language, number, unit }: BarValue & { language: string }): string {
  const written = formatWithUnit({
    locale: language,
    maximumFractionDigits: MAX_FRACTION_DIGITS,
    unit,
    value: number,
  });

  return written.replaceAll(NO_BREAK_SPACES, " ");
}
