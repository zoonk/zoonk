import { countAsks } from "@/components/dashboard/asked-count";
import { WriteCourseBar } from "@/components/dashboard/courses/write-course-button";
import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { MergeProblem } from "@/components/dashboard/merge/merge-problem";
import { MergedProblems } from "@/components/dashboard/merge/merged-problems";
import { ProblemCourse } from "@/components/dashboard/problem-course";
import { ProblemReadout } from "@/components/dashboard/problem-readout";
import { ProblemWordsList } from "@/components/dashboard/problem-words";
import { ShowOnPageBar } from "@/components/dashboard/show-on-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import {
  type BrandProblemDetail,
  getBrandProblem,
} from "@zoonk/core/brands/problems/get-brand-problem";
import { listMergeTargets } from "@zoonk/core/brands/problems/list-merge-targets";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/problems/[problemId]">;

/** The one next step: write its course, then put it on the page, where every visitor finds it. */
function ProblemBar({
  canWrite,
  problem: { course, id },
}: {
  canWrite: boolean;
  problem: BrandProblemDetail;
}) {
  if (!course) {
    return canWrite && <WriteCourseBar problemId={id} />;
  }

  return course.isReady && !course.isOnPage && <ShowOnPageBar courseId={course.id} />;
}

async function Problem({ params, searchParams }: Props) {
  const [{ problemId }, query] = await Promise.all([params, searchParams]);

  const [t, answer, { targets }, { person }] = await Promise.all([
    getExtracted(),
    getBrandProblem({ page: toPageNumber(query.page), problemId }).then(readyOrMissing),
    listMergeTargets({ problemId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { page, pages, problem, subscribed, words } = answer;

  const isOwn = problem.mergedInto === null;

  return (
    <DashboardChildPage
      actions={subscribed && isOwn && <MergeProblem problemId={problem.id} targets={targets} />}
      back={{ href: "/dashboard/problems", label: t("Problems") }}
      bar={isOwn && <ProblemBar canWrite={subscribed} problem={problem} />}
      measure="column"
      title={problem.title}
    >
      {problem.summary && (
        <p className="text-muted-foreground -mt-6 text-sm" lang={problem.language}>
          {problem.summary}
        </p>
      )}
      {countAsks(problem) > 0 && <ProblemReadout problem={problem} />}
      {problem.course && <ProblemCourse course={problem.course} />}
      <MergedProblems canEdit={subscribed} problem={problem} />
      {subscribed ? (
        <ProblemWordsList page={page} pages={pages} problemId={problem.id} words={words} />
      ) : (
        problem.people > 0 && <SubscribeInvite isOwner={person.role === "owner"} />
      )}
    </DashboardChildPage>
  );
}

async function ProblemSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/problems", label: t("Problems") }}
      measure="column"
      title={<PendingTitle />}
    >
      <RowsSkeleton lead />
    </DashboardChildPage>
  );
}

export default function ProblemPage(props: Props) {
  return (
    <Suspense fallback={<ProblemSkeleton />}>
      <Problem {...props} />
    </Suspense>
  );
}
