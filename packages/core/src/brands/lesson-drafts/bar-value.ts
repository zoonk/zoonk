import { formatLocalizedNumber, parseLocalizedNumber } from "@zoonk/utils/localized-number";

type BarValue = { number: number; unit: string };

const NUMBER = /[+\-\u2212]?\d(?:[\d.,\s]*\d)?/u;

/** “35%” is 35 and “%”, on whichever side it's written. Null without a number. */
export function readBarValue({
  language,
  value,
}: {
  language: string;
  value: string;
}): BarValue | null {
  const [digits] = NUMBER.exec(value) ?? [];
  const number = digits ? parseLocalizedNumber({ locale: language, text: digits }) : null;

  return digits && number !== null ? { number, unit: value.replace(digits, "").trim() } : null;
}

/** A bar's number as someone would type it in this language: “35%”, “2.5 h”. */
export function writeBarValue({ language, number, unit }: BarValue & { language: string }): string {
  const space = /^\p{L}/u.test(unit) ? " " : "";
  return `${formatLocalizedNumber({ locale: language, value: number })}${space}${unit}`;
}
