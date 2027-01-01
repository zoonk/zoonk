"use client";

import { carryNeed } from "@/components/library/carried-need";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { type GivingCompany } from "@/lib/giving-company";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { giveToCompanyAction } from "./try-actions";

/**
 * Nobody gets it by this press, and whoever may not give takes it too, so it doesn't say "give". Whoever belongs to
 * more than one company sees which it goes to.
 */
export function GiveToCompany({
  company: { address: company, isOneOfMany, name },
  need,
}: {
  company: GivingCompany;
  need: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const give = usePracticeAction();

  return (
    <>
      {isOneOfMany && <span className="text-muted-foreground me-2 text-sm">{name}</span>}
      <EnterButton
        busy={give.isBusy}
        onClick={() =>
          give.run(async () => {
            const given = await giveToCompanyAction({ company, locale, need });
            carryNeed(given?.need ?? "");
            return given;
          })
        }
      >
        {t({
          description: "Adds one of Zoonk's courses to a company's own list.",
          message: "Take it",
        })}
      </EnterButton>
    </>
  );
}
