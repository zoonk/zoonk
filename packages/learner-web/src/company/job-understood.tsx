"use client";

import { type NamedOpening } from "@zoonk/core/brands/openings/contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "@zoonk/learn/onboarding/onboarding-frame";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Fact, FactList } from "@zoonk/ui/patterns/company-page/step-screen";
import { useExtracted } from "next-intl";
import { getPathname } from "../i18n/navigation";
import { MENU_URLS } from "../lib/menu-urls";
import {
  ClosedJobNote,
  JobNote,
  JobWork,
  OpenJobsLink,
  PrepareAction,
  useStartPlan,
} from "./job-plan";

/** A goal that names a job a company lists here: that job, with the plan everyone gets for it. */
export function JobUnderstood({
  job: { company, opening },
  onChange,
}: {
  job: NamedOpening;
  onChange: () => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { busy, start, stop } = useStartPlan({ companySlug: company.slug, jobSlug: opening.slug });
  const closed = stop?.kind === "closed" ? stop : null;

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions
          note={
            !closed && (
              <JobNote
                companyName={company.name}
                isPaidByCompany={opening.isPaidByCompany}
                stop={stop}
              />
            )
          }
        >
          <OnboardingSecondaryButton disabled={busy} onClick={onChange}>
            {t("Fix something")}
          </OnboardingSecondaryButton>
          {closed ? (
            closed.hasOpenJobs && <OpenJobsLink href={`/b/${company.slug}#jobs`} />
          ) : (
            <PrepareAction
              busy={busy}
              onPrepare={start}
              stop={stop}
              upgradeHref={getPathname({ href: MENU_URLS.subscription, locale })}
            >
              {t("Build my plan")}
            </PrepareAction>
          )}
        </OnboardingActions>
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{t("Here’s what we understood")}</OnboardingTitle>
      </OnboardingHeading>

      <FactList>
        <Fact label={t({ description: "Over the title of a job.", message: "Job" })}>
          {opening.title}
        </Fact>
        <Fact label={t({ description: "Over the name of a company.", message: "Company" })}>
          <span className="flex items-center gap-2.5">
            <CompanyMark
              className="size-7"
              color={company.color}
              logo={company.logo}
              name={company.name}
            />
            <span className="flex min-w-0 flex-col">
              {company.name}
              <span className="text-muted-foreground text-sm font-normal">{company.domain}</span>
            </span>
          </span>
        </Fact>
      </FactList>

      <JobWork
        asks={opening.asks}
        title={t({
          description: "Over the main things a company's job asks someone to do or know.",
          message: "They ask for",
        })}
      />
      {closed && <ClosedJobNote />}
    </OnboardingColumn>
  );
}
