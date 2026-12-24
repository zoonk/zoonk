import { BillAlert } from "@/components/dashboard/billing/bill-alert";
import { WaitingRow } from "@/components/dashboard/changes/waiting-row";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { FreshHome } from "@/components/dashboard/fresh-home";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { TopProblem } from "@/components/dashboard/top-problem";
import { WeeklyFinishers } from "@/components/dashboard/weekly-finishers";
import { getAcademyName } from "@/lib/academy-name";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandHome } from "@zoonk/core/brands/numbers/get-brand-home";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function HomeContent() {
  const timeZone = await getStudyTimeZone();

  const [site, home, dashboard] = await Promise.all([
    getRequestTeamSite(),
    getBrandHome({ timeZone }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (site && isPrivateSite(site)) {
    return redirect({ href: SETUP_PATH, locale: await getAppLocale() });
  }

  const { subscribed, topProblem, weeks } = home;
  const { company, person } = dashboard;

  if (!topProblem && weeks.every((week) => week.people === 0)) {
    const locale = await getAppLocale();

    const [{ page, shelves }, title] = await Promise.all([
      getBrandPage().then(readyOrMissing),
      getAcademyName({ company: company.name, locale }),
    ]);

    return (
      <FreshHome
        address={company.address}
        canManage={person.role !== "member"}
        color={company.color}
        example={page?.example ?? ""}
        isOwner={person.role === "owner"}
        line={page?.line ?? null}
        logo={company.logo}
        name={company.name}
        shelves={shelves}
        title={title}
      />
    );
  }

  return (
    <div className="max-w-column flex flex-col gap-10">
      <BillAlert />
      {topProblem && <TopProblem canWrite={subscribed} problem={topProblem} />}
      <WaitingRow />
      <WeeklyFinishers weeks={weeks} />
      {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} />}
    </div>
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
    <DashboardRootPage className="gap-10" title={t("Home")}>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </DashboardRootPage>
  );
}
