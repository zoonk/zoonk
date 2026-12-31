import { formatLocalizedNumber, parseLocalizedNumber } from "@zoonk/utils/localized-number";

type BarValue = { number: number; unit: string };

const NUMBER = /[+\-\u2212]?\d(?:[\d.,\s]*\d)?/u;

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

export function writeBarValue({ language, number, unit }: BarValue & { language: string }): string {
  const space = /^\p{L}/u.test(unit) ? " " : "";
  return `${formatLocalizedNumber({ locale: language, value: number })}${space}${unit}`;
}
