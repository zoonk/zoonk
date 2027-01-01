import { FINDER_PLACES, type FinderPlace, findLawsIn, getFirstPlace } from "@/lib/law-finder";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type ReactNode } from "react";
import { FINDER_SLOT, getFinderCss } from "./finder-css";
import { FinderPicks } from "./finder-picks";
import { FoundLaws } from "./found-laws";

const FOUND: Record<FinderPlace, ReturnType<typeof findLawsIn>> = {
  BR: findLawsIn("BR"),
  EU: findLawsIn("EU"),
  GB: findLawsIn("GB"),
  US: findLawsIn("US"),
};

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
  const locale = useAppLocale();

  return (
    <div data-slot={FINDER_SLOT}>
      <style href={FINDER_SLOT} precedence="default">
        {getFinderCss(FOUND)}
      </style>
      <CenterHero lead={lead} size="hero" title={title} tone="mint">
        <FinderPicks found={FOUND} {...getFirstPlace({ currency, locale })} />
      </CenterHero>
      <Field tone="paper">
        {FINDER_PLACES.map((place) => (
          <div className="st-wrap st-room teams-laws" data-place={place} key={place}>
            <FoundLaws found={FOUND[place]} />
          </div>
        ))}
      </Field>
    </div>
  );
}
