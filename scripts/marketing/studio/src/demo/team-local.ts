"use client";

import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type Activity, type Requirement } from "@zoonk/core/requirements/requirement-contract";
import { findRequirement, requirements } from "@zoonk/core/requirements/requirements";
import { type Place } from "@zoonk/core/requirements/where";
import { toLawSections } from "@zoonk/core/teams/required/law-sections";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { TODAY, toId } from "./team-day";

const BILL_CURRENCY: Partial<Record<SupportedLocale, BillCurrency>> = {
  de: "eur",
  es: "mxn",
  fr: "eur",
  it: "eur",
  pt: "brl",
};

export function useBillCurrency(): BillCurrency {
  return BILL_CURRENCY[useAppLocale()] ?? "usd";
}

type Laws = {
  /** What the company did already of what the main law asks the company itself to do. */
  done: readonly string[];
  main: string;
  place: Place;
  /** What's on the company's list. */
  taken: readonly string[];
};

const NEW_YORK: Laws = {
  done: ["policy", "written-notice"],
  main: "us-harassment-new-york",
  place: { country: "US", region: "NY" },
  taken: ["us-harassment-new-york", "us-fire"],
};

const BRAZIL: Laws = {
  done: ["conduct-rules", "reporting"],
  main: "br-harassment",
  place: { country: "BR", region: "PR" },
  taken: ["br-harassment", "br-safety-basics"],
};

function inEurope(country: string): Laws {
  return {
    done: ["risk-assessment", "helpers"],
    main: "eu-office-safety",
    place: { country },
    taken: ["eu-job-safety", "eu-personal-data"],
  };
}

const EUROPEAN_COUNTRY: Partial<Record<SupportedLocale, string>> = {
  es: "ES",
  fr: "FR",
  it: "IT",
  pl: "PL",
  pt: "PT",
};

export function useEuropeanPlace(): Place {
  return { country: EUROPEAN_COUNTRY[useAppLocale()] ?? "DE" };
}

/** A law's words come only in the languages of where it applies, so each picture has the laws its reader can read. */
const LAWS: Partial<Record<SupportedLocale, Laws>> = {
  de: inEurope("DE"),
  fr: inEurope("FR"),
  it: inEurope("IT"),
  pl: inEurope("PL"),
  pt: BRAZIL,
};

export function useLaws(): Laws {
  return LAWS[useAppLocale()] ?? NEW_YORK;
}

export function useMainLaw(): Requirement {
  const { main } = useLaws();
  const law = findRequirement(main);

  if (!law) {
    throw new Error(`No lessons for ${main}`);
  }

  return law;
}

/** What a furniture shop's people do. */
export const SHOP_WORK: readonly Activity[] = ["retail"];

export const OUR_LAWS = new Map(
  requirements.map(({ id }) => [id, { languages: [], mark: null, version: 1 }]),
);

/** The laws of a place, as the app lists them for a company with these on its list. */
export function listSections(place: Place, taken: readonly string[]) {
  return toLawSections(place, {
    idOf: new Map(taken.map((cardId, index) => [cardId, toId(index + 1)])),
    ours: OUR_LAWS,
    pictureOf: () => null,
    today: TODAY,
    work: SHOP_WORK,
  });
}
