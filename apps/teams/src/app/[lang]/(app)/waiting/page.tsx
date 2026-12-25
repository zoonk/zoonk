import { SignInGate } from "@/components/app/sign-in-gate";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { MY_COMPANY_PATH, NEW_COMPANY_PATH } from "@/lib/company-paths";
import { type MyCompanies, getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { buttonVariants } from "@zoonk/ui/components/button";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "[waiting-title] Title of the page somebody sees while their company still has to let them in.",
      message: "Almost there",
    }),
  };
}

type Waiting = MyCompanies["waiting"][number];

async function WaitsFor({ waitsFor, ...company }: Waiting) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const words = {
    day: {
      line: t("We’ll write to you when it opens."),
      title:
        waitsFor.for === "day"
          ? t("You start on {day}", {
              day: formatIsoDate({
                isoDate: toIsoDay(waitsFor.day),
                locale,
                role: "sentence",
                today: toIsoDay(new Date()),
                weekday: true,
              }),
            })
          : "",
    },
    plan: {
      line: t("Whoever set it up has one thing left to do. We’ll write to you when it opens."),
      title: t("{company} opens soon", { company: company.name }),
    },
    yes: {
      line: t("We told them. We’ll write to you when they say yes."),
      title: t("Waiting for a yes from {company}", { company: company.name }),
    },
  }[waitsFor.for];

  return (
    <StepPage mark={<CompanyName {...company} />} title={words.title}>
      <p>{words.line}</p>
      {waitsFor.for !== "day" && <RefreshUntilReady again={t("Check again")} />}
    </StepPage>
  );
}

async function Waits() {
  const [t, mine] = await Promise.all([getExtracted(), getMyCompanies()]);

  if (!mine) {
    return <SignInGate />;
  }

  const [first] = mine.waiting;

  if (first) {
    return <WaitsFor {...first} />;
  }

  if (mine.companies.length > 0) {
    return redirect({ href: MY_COMPANY_PATH, locale: await getAppLocale() });
  }

  return (
    <StepPage title={t("You’re not in a company yet")}>
      <LearnLink
        className={buttonVariants({ className: "self-start", size: "lg" })}
        href={NEW_COMPANY_PATH}
        prefetch={false}
      >
        {t("Add a company")}
      </LearnLink>
    </StepPage>
  );
}

export default function WaitingPage() {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Waits />
    </Suspense>
  );
}
