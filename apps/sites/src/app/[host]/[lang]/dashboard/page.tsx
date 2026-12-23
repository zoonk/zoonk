import { BillAlert } from "@/components/dashboard/billing/bill-alert";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { FreshHome } from "@/components/dashboard/fresh-home";
import { TopProblem } from "@/components/dashboard/top-problem";
import { WeeklyFinishers } from "@/components/dashboard/weekly-finishers";
import { getBrandHome } from "@zoonk/core/brands/numbers/get-brand-home";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getSitePage } from "@zoonk/core/brands/sites/get-site";
import { WaitingRow } from "@zoonk/dashboard/changes/waiting-row";
import { readyOrMissing } from "@zoonk/dashboard/page/dashboard-answer";
import { SubscribeInvite } from "@zoonk/dashboard/page/subscribe-invite";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function HomeContent() {
  const timeZone = await getStudyTimeZone();

  const [home, dashboard] = await Promise.all([
    getBrandHome({ timeZone }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { subscribed, topProblem, weeks } = home;
  const { company, person } = dashboard;

  if (!topProblem && weeks.every((week) => week.people === 0)) {
    const [language = "en"] = company.languages;
    const page = await getSitePage({ language, organizationId: company.id });

    return (
      <FreshHome
        address={company.address}
        canManage={person.role !== "member"}
        color={company.color}
        example={page?.example ?? ""}
        isOwner={person.role === "owner"}
        logo={company.logo}
        name={company.name}
        question={page?.question ?? company.name}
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
