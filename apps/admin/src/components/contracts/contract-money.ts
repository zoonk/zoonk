import { BILLING_CURRENCIES, getMinorDigits } from "@zoonk/utils/currency";

const OTHERS = ["cop", "pen", "ars", "crc", "pab", "gtq", "dop", "bob", "pyg", "ngn", "kes", "zar"];

/** Every currency a customer of ours is likely to sign in, the ones we price in first. */
export const CONTRACT_CURRENCIES = [...new Set([...BILLING_CURRENCIES, ...OTHERS])].map((code) =>
  code.toUpperCase(),
);

/**
 * What staff typed, in the currency's smallest unit: "108,000" or "108000.50". Null for anything that isn't
 * an amount, so a comma meant as a decimal is asked about instead of read as thousands.
 */
export function parseAmount(typed: string, currency: string): number | null {
  const text = typed.trim();

  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/u.test(text)) {
    return null;
  }

  const amount = Math.round(Number(text.replaceAll(",", "")) * 10 ** getMinorDigits(currency));
  return amount > 0 ? amount : null;
}

export function writeAmount(amount: number, currency: string): string {
  const digits = getMinorDigits(currency);
  const value = amount / 10 ** digits;

  return new Intl.NumberFormat("en", {
    maximumFractionDigits: digits,
    minimumFractionDigits: Number.isInteger(value) ? 0 : digits,
  }).format(value);
}
