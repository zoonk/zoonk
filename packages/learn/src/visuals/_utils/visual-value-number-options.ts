import { fractionDigitsFor } from "@zoonk/utils/localized-number";

export function visualValueNumberOptions(value: number) {
  return { maximumFractionDigits: Math.max(2, fractionDigitsFor(value)), minimumFractionDigits: 0 };
}
