import { findAllLaws, getFirstPlace } from "@/lib/law-finder";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type ReactNode } from "react";
import { FINDER_SLOT, getFinderCss } from "./finder-css";
import { FinderPicks } from "./finder-picks";
import { FoundLaws } from "./found-laws";

const FOUND = findAllLaws();

/** The page's first screen is the tool: where somebody is, what their people do, and the laws on it right under. */
export function LawFinder({
  currency,
  lead,
  title,
}: {
  currency: BillCurrency;
  lead: ReactNode;
  title: ReactNode;
}) {
  const { member, place } = getFirstPlace({ currency, locale: useAppLocale() });

  return (
    <div data-slot={FINDER_SLOT}>
      <style href={FINDER_SLOT} precedence="default">
        {getFinderCss(FOUND)}
      </style>
      <CenterHero lead={lead} size="hero" title={title} tone="mint">
        <FinderPicks place={place} work={FOUND.work} />
      </CenterHero>
      <Field tone="paper">
        <div className="st-wrap st-room teams-laws">
          <FoundLaws found={FOUND} member={member} />
        </div>
      </Field>
    </div>
  );
}
