"use client";

import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import {
  type Requirement,
  type RequirementPlace,
} from "@zoonk/core/requirements/requirement-contract";
import { findRequirement } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";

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
  ordered: readonly string[];
  place: RequirementPlace;
  /** What everybody at this company takes already. */
  taken: readonly string[];
  usual: readonly string[];
};

const NEW_YORK: Laws = {
  done: ["policy", "written-notice"],
  main: "us-harassment-new-york",
  ordered: ["us-harassment-new-york", "us-fire", "us-safety-committees-new-york"],
  place: { country: "US", region: "NY" },
  taken: ["us-harassment-new-york", "us-fire"],
  usual: ["us-ai-at-work"],
};

const BRAZIL: Laws = {
  done: ["conduct-rules", "reporting"],
  main: "br-harassment",
  ordered: ["br-harassment", "br-safety-basics", "br-personal-data"],
  place: { country: "BR", region: "PR" },
  taken: ["br-harassment", "br-safety-basics"],
  usual: ["br-phishing", "br-ai-at-work", "br-corruption"],
};

function inEurope(country: string): Laws {
  return {
    done: ["risk-assessment", "helpers"],
    main: "eu-office-safety",
    ordered: ["eu-job-safety", "eu-personal-data", "eu-first-aid"],
    place: { country },
    taken: ["eu-job-safety", "eu-personal-data"],
    usual: ["eu-corruption"],
  };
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
