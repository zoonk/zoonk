import { BillAlert } from "@/components/dashboard/billing/bill-alert";
import { WaitingRow } from "@/components/dashboard/changes/waiting-row";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { FreshHome } from "@/components/dashboard/fresh-home";
import { HomeCards } from "@/components/dashboard/home-cards";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { TopProblem } from "@/components/dashboard/top-problem";
import { WeeklyFinishers } from "@/components/dashboard/weekly-finishers";
import { getAcademyName } from "@/lib/academy-name";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getMainLanguage } from "@/lib/site";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { getBrandHome } from "@zoonk/core/brands/numbers/get-brand-home";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getRequestTeamSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

function HomeFrame(
  props: Pick<React.ComponentProps<typeof DashboardRootPage>, "children" | "title">,
) {
  return <DashboardRootPage className="gap-12" {...props} />;
}

async function HomeContent() {
  const [locale, timeZone] = await Promise.all([getAppLocale(), getStudyTimeZone()]);

  const [site, home, dashboard] = await Promise.all([
    getRequestTeamSite(),
    getBrandHome({ timeZone }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (!site || isPrivateSite(site)) {
    return redirect({ href: SETUP_PATH, locale });
  }

  const { cards, subscribed, topProblem, weeks } = home;
  const { company, person } = dashboard;
  // What a company told us its customers ask, while it set its academy up, isn't anyone coming yet.
  const isNew = !topProblem?.people && weeks.every((week) => week.people === 0);

  const place = { language: getMainLanguage(site), organizationId: company.id };

  const [t, title, { courses }, page] = await Promise.all([
    getExtracted(),
    getAcademyName({ company: company.name, locale }),
    getAcademy(place),
    getSitePage(place),
  ]);

  const pictures = { courses, example: page?.example ?? "" };

  if (isNew) {
    return (
      <HomeFrame title={t("Your academy is live")}>
        <FreshHome
          address={company.address}
          color={company.color}
          course={courses[0]}
          title={title}
        />
        {topProblem && (
          <div className="max-w-column">
            <TopProblem canWrite={subscribed} problem={topProblem} />
          </div>
        )}
        <HomeCards cards={cards} {...pictures} />
      </HomeFrame>
    );
  }

  return (
    <HomeFrame title={t("Home")}>
      <div className="max-w-column flex flex-col gap-10">
        <BillAlert />
        {topProblem && <TopProblem canWrite={subscribed} problem={topProblem} />}
        <WaitingRow />
        <WeeklyFinishers weeks={weeks} />
        {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} />}
      </div>
      <HomeCards cards={cards} {...pictures} />
    </HomeFrame>
  );
}

function HomeSkeleton() {
  return (
    <>
      <Skeleton className="h-44 rounded-xl sm:h-33" />
      <div className="flex flex-col gap-5">
        <Skeleton className="h-11 w-56 rounded-md" />
        <Skeleton className="h-24 rounded-md sm:h-32" />
      </div>
    </>
  );
}

export default async function HomePage() {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <HomeFrame title={t("Home")}>
          <HomeSkeleton />
        </HomeFrame>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
