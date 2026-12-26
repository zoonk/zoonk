import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { isJsonObject } from "@zoonk/utils/json";
import { type FactId } from "./fact-sheets";
import { type Found } from "./new-company";

const KEY = "zoonk:new-company";

export type KeptCompany = {
  editing: FactId | null;
  facts: CompanyFacts;
  found: Found;
  me: string;
  /** In a sheet that's open, and not saved yet. */
  typing: Partial<CompanyFacts>;
};

/**
 * What somebody told us of their company stays in this tab until it's opened, since a phone loads the page again after
 * another app. `owner` is whose it is, so the next account in the tab doesn't find it.
 */
export function readKeptCompany(owner: string): KeptCompany | null {
  const kept = tabStorage.getJson(KEY);

  return isJsonObject(kept) && kept.owner === owner && isJsonObject(kept.company)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepCompany` writes it, and the server reads each fact again.
      (kept.company as KeptCompany)
    : null;
}

export function keepCompany(owner: string, company: KeptCompany): void {
  tabStorage.set(KEY, JSON.stringify({ company, owner }));
}

export function forgetCompany(): void {
  tabStorage.remove(KEY);
}
