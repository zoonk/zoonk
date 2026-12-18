import { getFormattingLocale } from "@zoonk/utils/locale";

export type Outcome = "blank" | "partial" | "right" | "wrong";

export function getFormats(locale: string) {
  const formatting = getFormattingLocale(locale);

  return {
    number: new Intl.NumberFormat(formatting, { maximumFractionDigits: 2 }),
    percent: new Intl.NumberFormat(formatting, { maximumFractionDigits: 0, style: "percent" }),
  };
}
