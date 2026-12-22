import { KeepGoingButton } from "@/components/keep-going-button";
import { getCompanySite } from "@/lib/site";
import { getCompanyPause } from "@zoonk/core/brands/billing/get-company-pause";
import { Fact, FactList, StepScreen } from "@zoonk/learn/company/step-screen";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { type Metadata } from "next";
import { getExtracted, getFormatter } from "next-intl/server";
import { Suspense } from "react";

export const metadata: Metadata = { robots: { follow: false, index: false } };

async function Paused() {
  const [t, format, site, pause, timeZone] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getCompanySite(),
    getCompanyPause(),
    getStudyTimeZone(),
  ]);

  if (!pause) {
    return redirect({ href: "/today", locale: await getAppLocale() });
  }

  const { backAt, lessonsLeft } = pause;
  const date = format.dateTime(backAt, { day: "numeric", month: "long", timeZone });

  return (
    <StepScreen
      actions={<KeepGoingButton />}
      mark={<CompanyHomeLink />}
      title={t({
        description:
          "Title when a company paid for as many lessons as it wanted to this month. {company} is its name and {date} the day it pays for lessons again, like “January 1”.",
        message: "Lessons from {company} are back on {date}",
        values: { company: site.name, date },
      })}
    >
      <FactList>
        <Fact
          label={t({
            description:
              "Over what someone uses until a company pays for their lessons again: “Your own Zoonk plan”.",
            message: "Until then",
          })}
        >
          {t("Your own Zoonk plan")}
        </Fact>
        {lessonsLeft !== null && (
          <Fact
            label={t({
              description: "Over how many lessons someone's own plan still has this month.",
              message: "This month",
            })}
          >
            {t("{count, plural, =0 {No lessons left} one {# lesson left} other {# lessons left}}", {
              count: lessonsLeft,
            })}
          </Fact>
        )}
      </FactList>
    </StepScreen>
  );
}

export default function PausedPage() {
  return (
    <Suspense>
      <Paused />
    </Suspense>
  );
}
