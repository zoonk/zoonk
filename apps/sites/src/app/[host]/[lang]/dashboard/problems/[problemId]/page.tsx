import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { MakeLessonBar } from "@/components/dashboard/make-lesson";
import { MergeProblem } from "@/components/dashboard/merge/merge-problem";
import { MergedProblems } from "@/components/dashboard/merge/merged-problems";
import { ProblemLesson } from "@/components/dashboard/problem-lesson";
import { ProblemReadout } from "@/components/dashboard/problem-readout";
import { ShowOnPageBar } from "@/components/dashboard/show-on-page";
import { readyOrMissing } from "@/lib/dashboard-answer";
import {
  type BrandProblemDetail,
  getBrandProblem,
} from "@zoonk/core/brands/problems/get-brand-problem";
import { listMergeTargets } from "@zoonk/core/brands/problems/list-merge-targets";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/problems/[problemId]">;

/** The one next step: make its lesson, then put it on the page, where every visitor finds it. */
function ProblemBar({ problem: { id, lesson } }: { problem: BrandProblemDetail }) {
  if (!lesson) {
    return <MakeLessonBar problemId={id} />;
  }

  return !lesson.isOnPage && <ShowOnPageBar courseId={lesson.courseId} />;
}

async function Problem({ params }: Props) {
  const { problemId } = await params;

  const [t, { problem, subscribed }, { targets }] = await Promise.all([
    getExtracted(),
    getBrandProblem({ problemId }).then(readyOrMissing),
    listMergeTargets({ problemId }).then(readyOrMissing),
  ]);

  const isOwn = problem.mergedInto === null;

  return (
    <DashboardChildPage
      actions={subscribed && isOwn && <MergeProblem problemId={problem.id} targets={targets} />}
      back={{
        href: "/dashboard/problems",
        label: t({
          description:
            "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
          id: "askedQuestions",
          message: "Questions",
        }),
      }}
      bar={isOwn && <ProblemBar problem={problem} />}
      measure="column"
      title={<span lang={problem.language}>{problem.title}</span>}
    >
      {problem.summary && (
        <p className="text-muted-foreground -mt-6 text-sm" lang={problem.language}>
          {problem.summary}
        </p>
      )}
      <ProblemReadout problem={problem} />
      {problem.lesson && <ProblemLesson lesson={problem.lesson} />}
      <MergedProblems canEdit={subscribed} problem={problem} />
    </DashboardChildPage>
  );
}

async function ProblemSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{
        href: "/dashboard/problems",
        label: t({
          description:
            "[asked-questions] What people sent a company from its page, as a page of its dashboard.",
          id: "askedQuestions",
          message: "Questions",
        }),
      }}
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
