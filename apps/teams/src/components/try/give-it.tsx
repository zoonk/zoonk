"use client";

import { carryNeed } from "@/components/library/carried-need";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { giveToCompanyAction } from "./try-actions";

/** For somebody who has a company already: it goes there at once, and the page it's on now opens. */
export function GiveToCompany({
  children,
  company,
  need,
}: {
  children: React.ReactNode;
  company: string;
  need: string;
}) {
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
      {children}
    </EnterButton>
  );
}
