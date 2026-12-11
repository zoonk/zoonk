import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainFinishedChapterMaps } from "@/components/learn/main-finished-chapter-map";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { redirect } from "@/i18n/navigation";
import { getCurrentGoal } from "@/lib/learn/current-goal";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { TEST_OUT_FROM_SESSION_PARAM, TEST_OUT_RUN_PARAM } from "@/lib/test-out/test-out-params";
import { getTestOut } from "@zoonk/core/learner/test-out/get-test-out";
import { type TestOutScope } from "@zoonk/core/learner/test-out/test-out-contract";
import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { TestOutClient, TestOutPreparingClient } from "./test-out-client";

type Props = PageProps<"/[lang]/test-out/[testOutId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted("stepKinds");

  return {
    robots: { follow: false, index: false },
    title: t({
      description: "[step-kind] A test-out page's title in the browser.",
      message: "Test",
    }),
  };
}

type TestOutView = Extract<Awaited<ReturnType<typeof getTestOut>>, { status: "ready" }>["testOut"];

function readScope(testOut: TestOutView): TestOutScope | null {
  if (testOut.chapterId) {
    return { chapterId: testOut.chapterId };
  }

  return testOut.level ? { level: testOut.level } : null;
}

async function readTitle(testOut: TestOutView) {
  const [t, locale] = await Promise.all([getExtracted(), lang()]);

  if (!testOut.targetLanguage || !testOut.level) {
    return testOut.chapterTitle ?? t("This chapter");
  }

  return t({
    description:
      '[joined-parts] A language and a CEFR level, such as "Spanish B2": what a level\'s test covers.',
    message: "{language} {level}",
    values: {
      language: getLanguageNameInSentence({
        targetLanguage: testOut.targetLanguage,
        userLanguage: locale,
      }),
      level: testOut.level,
    },
  });
}

function readCloseHref({ fromSession, scope }: { fromSession: boolean; scope: TestOutScope }) {
  if (fromSession) {
    return "/today";
  }

  return "chapterId" in scope ? `/content/chapters/${scope.chapterId}` : "/plan";
}

async function TestOutBody({ params, searchParams }: Props) {
  const [{ lang: locale, testOutId }, query, goal] = await Promise.all([
    params,
    searchParams,
    getCurrentGoal(),
  ]);

  if (!goal) {
    redirect({ href: "/today", locale });
    return null;
  }

  const [read, buddy] = await Promise.all([
    getTestOut({ goalId: goal.id, testOutId }),
    getLearnerBuddy(),
  ]);

  const testOut = read.status === "ready" ? read.testOut : null;
  const scope = testOut && readScope(testOut);

  if (!testOut || !scope) {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const page = {
    closeHref: readCloseHref({ fromSession: Boolean(query[TEST_OUT_FROM_SESSION_PARAM]), scope }),
    goalId: goal.id,
    scope,
    testOutId,
    title: await readTitle(testOut),
  };

  const { result } = testOut;

  if (!result && testOut.questions.length === 0) {
    const run = query[TEST_OUT_RUN_PARAM];

    return (
      <TestOutPreparingClient generationId={typeof run === "string" ? run : null} page={page} />
    );
  }

  // Finishing reads this page again as its result. One tree for both keeps the run mounted, so
  // the result it just got back still tells what the test earned.
  return (
    <DrawnMath content={testOut.questions}>
      <StoryHostView>
        <TestOutClient
          buddy={buddy}
          lessonsAhead={testOut.lessonsAhead}
          page={page}
          recorded={
            result && {
              answered: result.answered,
              changeId: result.changeId,
              correct: result.correct,
              passed: result.passed,
              skippedLessons: result.lessonsSkipped,
              total: result.total,
              undone: result.undone,
            }
          }
          test={
            result
              ? null
              : {
                  answered: testOut.answered,
                  id: testOut.id,
                  questions: testOut.questions,
                  trueFalseLabels: testOut.trueFalseLabels,
                }
          }
        />
      </StoryHostView>
    </DrawnMath>
  );
}

function TestOutSkeleton() {
  return (
    <TaskSkeleton
      actions={<Skeleton className="h-11 w-36 shrink-0 rounded-lg" />}
      aside={
        <>
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </>
      }
      menu
      progress
      title={<Skeleton className="h-4 w-40" />}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-5.5 w-48 rounded-sm lg:hidden" />
        <Skeleton className="ml-auto h-3 w-10" />
      </div>
      <QuestionSkeleton />
    </TaskSkeleton>
  );
}

export default function TestOutPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/test-out/[testOutId]/page.tsx" />
      <Suspense fallback={<TestOutSkeleton />}>
        <MainLearnProvider>
          <MainFinishedChapterMaps>
            <TestOutBody {...props} />
          </MainFinishedChapterMaps>
        </MainLearnProvider>
      </Suspense>
    </>
  );
}
