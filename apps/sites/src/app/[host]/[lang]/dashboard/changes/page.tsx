import { listBrandChanges } from "@zoonk/core/brands/changes/list-brand-changes";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { PastChanges, WaitingChanges } from "@zoonk/dashboard/changes/change-list";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing, toSearchText } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/changes">;

async function Changes({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const before = toSearchText(query.before);

  const [t, waiting, history, { subscribed }] = await Promise.all([
    getExtracted(),
    listBrandChanges({ show: "waiting" }).then(readyOrMissing),
    listBrandChanges({ after: before, show: "history" }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  if (waiting.changes.length === 0 && history.changes.length === 0) {
    return <p className="text-muted-foreground">{t("Nothing has changed yet.")}</p>;
  }

  return (
    <>
      {!before && waiting.changes.length > 0 && <WaitingChanges changes={waiting.changes} />}
      {history.changes.length > 0 && <PastChanges canUndo={subscribed} changes={history.changes} />}
      {history.next && (
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href={`/dashboard/changes?before=${history.next}`}
        >
          {t("Older changes")}
        </LearnLink>
      )}
    </>
  );
}

export default async function ChangesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/settings", label: t("Settings") }}
      className="gap-10"
      measure="column"
      title={t("Changes")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Changes searchParams={searchParams} />
      </Suspense>
    </DashboardChildPage>
  );
}
