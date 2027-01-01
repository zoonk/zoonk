"use client";

import { carryNeed } from "@/components/library/carried-need";
import { giveToCompanyAction } from "@/components/try/try-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { redirect, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useEffect, useRef, useState } from "react";
import { StepsGuard } from "../steps/steps-guard";
import { AlreadyOpen, ListedAt } from "./already-open";
import { NameCompany } from "./name-company";

type Step = "listed" | "name" | "opened";

/** Whoever a company put on its list is let in before anything else is asked. */
function getFirstStep({ listed, opened }: CompanyStart): Step {
  if (listed.length > 0) {
    return "listed";
  }

  return opened.length > 0 ? "opened" : "name";
}

type Props = {
  backHref: string;
  /** One they run already, for whoever didn't ask for another. */
  company: string | null;
  language: SupportedLocale;
  need: string | null;
  place: Pick<CompanyFacts, "city" | "country" | "region">;
  start: CompanyStart;
};

export function NewCompany({ company: running, language, need, start, ...page }: Props) {
  const router = useRouter();
  const locale = useAppLocale();
  const [company, setCompany] = useState(running);
  const [step, setStep] = useState(() => getFirstStep(start));
  const made = useRef(running);

  // Next.js keeps this page as it was left, so once it's behind them it leads to the company they made here.
  useEffect(() => () => setCompany(made.current), []);

  if (company) {
    return redirect({ href: getCompanyPath(company), locale });
  }

  /** On to giving what they saw, or to the one question of an empty company. */
  const openFirst = async (address: string) => {
    const { data: given } = need
      ? await safeAsync(() => giveToCompanyAction({ company: address, locale: language, need }))
      : { data: null };

    made.current = address;
    carryNeed(given?.need ?? "");
    router.push(given?.href ?? getCompanyPath(address));
  };

  const drawStep = () => {
    if (step === "listed") {
      return <ListedAt companies={start.listed} onOpenAnother={() => setStep("name")} />;
    }

    if (step === "opened") {
      return (
        <AlreadyOpen
          companies={start.opened}
          email={start.email}
          onOpenAnother={() => setStep("name")}
          personName={start.personName}
        />
      );
    }

    return (
      <NameCompany language={language} need={need} onOpened={openFirst} start={start} {...page} />
    );
  };

  return <StepsGuard shown={step}>{drawStep()}</StepsGuard>;
}
