"use client";

import { carryNeed } from "@/components/library/carried-need";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { giveToCompanyAction } from "./try-actions";

/**
 * For somebody who has a company already: it goes there at once, and the page where they give it opens. Nobody gets it
 * by this press, and whoever may not give takes it too, so it doesn't say "give".
 */
export function GiveToCompany({ company, need }: { company: string; need: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const give = usePracticeAction();

  return (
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
  );
}
