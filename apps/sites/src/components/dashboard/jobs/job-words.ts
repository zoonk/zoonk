import { type CompanyJobDetail } from "@zoonk/core/brands/openings/get-company-job";
import { toWebAddress } from "./web-address";

export type JobSection = keyof CompanyJobDetail["sections"];

export type JobWords = CompanyJobDetail["sections"] &
  Pick<
    CompanyJobDetail,
    | "applyUrl"
    | "closesOn"
    | "employment"
    | "pay"
    | "payCurrency"
    | "payMax"
    | "payMin"
    | "payPeriod"
    | "place"
    | "team"
    | "title"
    | "workMode"
  >;

export const NEW_JOB: JobWords = {
  about: [],
  applyUrl: "",
  asks: [],
  closesOn: null,
  company: [],
  does: [],
  employment: null,
  offers: [],
  pay: null,
  payCurrency: null,
  payMax: null,
  payMin: null,
  payPeriod: null,
  place: null,
  plus: [],
  steps: [],
  team: null,
  title: "",
  workMode: null,
};

export function toJobWords(job: CompanyJobDetail): JobWords {
  return {
    ...job.sections,
    applyUrl: job.applyUrl,
    closesOn: job.closesOn,
    employment: job.employment,
    pay: job.pay,
    payCurrency: job.payCurrency,
    payMax: job.payMax,
    payMin: job.payMin,
    payPeriod: job.payPeriod,
    place: job.place,
    team: job.team,
    title: job.title,
    workMode: job.workMode,
  };
}

function cleanLines(lines: readonly string[]): string[] {
  return lines.map((line) => line.replaceAll(/\s+/gu, " ").trim()).filter(Boolean);
}

/** One amount is the pay, whichever of the two someone typed. */
function cleanPay({ payCurrency, payMax, payMin, payPeriod }: JobWords) {
  const [low, high] = [payMin ?? payMax, payMax ?? payMin];

  return low === null || high === null
    ? { payCurrency: null, payMax: null, payMin: null, payPeriod: null }
    : {
        payCurrency: payCurrency ?? "USD",
        payMax: Math.max(low, high),
        payMin: Math.min(low, high),
        payPeriod: payPeriod ?? ("year" as const),
      };
}

export function cleanJob(words: JobWords): JobWords {
  return {
    ...words,
    ...cleanPay(words),
    about: cleanLines(words.about),
    applyUrl: toWebAddress(words.applyUrl),
    asks: cleanLines(words.asks),
    company: cleanLines(words.company),
    does: cleanLines(words.does),
    offers: cleanLines(words.offers),
    place: words.place?.trim() || null,
    plus: cleanLines(words.plus),
    steps: cleanLines(words.steps),
    team: words.team?.trim() || null,
    title: words.title.trim(),
  };
}
