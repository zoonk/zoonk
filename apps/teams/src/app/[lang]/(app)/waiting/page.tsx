import { SignInGate } from "@/components/app/sign-in-gate";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import {
  MY_COMPANY_PATH,
  NEW_COMPANY_PATH,
  WAITS_FOR_PARAM,
  getCompanyPath,
} from "@/lib/company-paths";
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
import { io } from "next/cache";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/waiting">;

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
  // The day is said beside today's, which only a request knows.
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale(), io()]);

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
      line:
        waitsFor.for === "yes" && waitsFor.isTold
          ? t("We told them. We’ll write to you when they say yes.")
          : t("We’re letting them know. We’ll write to you when they say yes."),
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

async function Waits({ searchParams }: Pick<Props, "searchParams">) {
  const [t, locale, mine, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMyCompanies(),
    searchParams,
  ]);

  if (!mine) {
    return <SignInGate />;
  }

  const isAwaited = ({ id }: { id: string }) => id === query[WAITS_FOR_PARAM];
  const opened = mine.companies.find((company) => isAwaited(company));

  if (opened) {
    return redirect({ href: getCompanyPath(opened.address), locale });
  }

  const awaited = mine.waiting.find((company) => isAwaited(company));

  // Nobody is kept waiting by a page that names no company, or one that said no, while another is open to them.
  if (!awaited && mine.companies.length > 0) {
    return redirect({ href: MY_COMPANY_PATH, locale });
  }

  const shown = awaited ?? mine.waiting.at(0);

  if (shown) {
    return <WaitsFor {...shown} />;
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

export default function WaitingPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Waits searchParams={searchParams} />
    </Suspense>
  );
}
