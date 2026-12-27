/**
 * What a dollar is worth in each currency schools pay in (27 Dec 2026). Only for our own team to set a cost in
 * dollars beside what a customer pays, so a few percent off changes nothing.
 */
const PER_USD: Record<string, number> = {
  AUD: 1.53,
  BRL: 5.65,
  CAD: 1.43,
  CHF: 0.86,
  CLP: 1014,
  COP: 3427,
  DKK: 6.98,
  EUR: 0.93,
  GBP: 0.78,
  HKD: 7.84,
  HUF: 342,
  ILS: 3.3,
  INR: 93,
  ISK: 127,
  JPY: 162,
  KRW: 1335,
  MXN: 19.9,
  NOK: 9.95,
  NZD: 1.85,
  PLN: 4.14,
  SEK: 10.5,
  SGD: 1.3,
  TRY: 51.6,
  USD: 1,
  UYU: 41.4,
};

/** Null for a currency we have no rate of. */
export function toUsd({ amount, currency }: { amount: number; currency: string }): number | null {
  const rate = PER_USD[currency.toUpperCase()];
  return rate ? amount / rate : null;
}
