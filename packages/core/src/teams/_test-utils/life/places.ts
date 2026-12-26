import { after } from "../model-calendar";
import { type Random } from "../random-numbers";

/** Where a company is: what it's billed in, and the prices it reads there, in cents. */
export const COUNTRIES = {
  BR: { lesson: 370, person: 1900, rates: ["5.68", "6.01", "5.49"] },
  DE: { lesson: 60, person: 450, rates: ["0.94", "0.9", "0.97"] },
  GB: { lesson: 50, person: 400, rates: ["0.78", "0.74", "0.81"] },
  MX: { lesson: 1300, person: 7900, rates: ["20.03", "18.5", "21.2"] },
  US: { lesson: 60, person: 500, rates: ["1"] },
} as const;

export type Country = keyof typeof COUNTRIES;

/** What the bank says a dollar is in its currency, which moves on the first day of each month. */
export function rateOn(country: Country, day: string): string {
  const { rates } = COUNTRIES[country];
  return rates[Number(day.slice("2027-".length, "2027-01".length)) % rates.length] ?? "1";
}

const PICKED = ["US", "US", "US", "DE", "GB", "BR", "MX"] as const satisfies Country[];

const DAYS_IN_YEAR = 365;
/** A life goes on for a few months, so the night is somewhere in it. */
const DAYS_BEFORE = 45;

/** None of them moves its clocks. */
const STEADY = [
  "America/Phoenix",
  "America/Sao_Paulo",
  "Pacific/Honolulu",
  "Pacific/Kiritimati",
] as const;

type Night = { day: string; timeZone: string };

/** A night the clocks changed: at two or three in the morning, or, in São Paulo then, at midnight itself. */
const NIGHTS: readonly [Night, ...Night[]] = [
  { day: "2027-03-14", timeZone: "America/New_York" },
  { day: "2027-11-07", timeZone: "America/New_York" },
  { day: "2027-03-28", timeZone: "Europe/Berlin" },
  { day: "2027-10-31", timeZone: "Europe/Berlin" },
  { day: "2018-02-18", timeZone: "America/Sao_Paulo" },
  { day: "2018-11-04", timeZone: "America/Sao_Paulo" },
];

export type Beginning = { country: Country; since: string; timeZone: string };

/** Where a company is and the day it opens: half of them have a night when the clocks change ahead. */
export function pickBeginning(random: Random): Beginning {
  const country = random.pick(PICKED);

  if (random.pick([true, false])) {
    const { day, timeZone } = random.pick(NIGHTS);
    return { country, since: after(day, -random.between({ from: 0, to: DAYS_BEFORE })), timeZone };
  }

  const days = random.between({ from: 0, to: DAYS_IN_YEAR });
  return { country, since: after("2027-01-01", days), timeZone: random.pick(STEADY) };
}
