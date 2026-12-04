import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { redirect } from "@/i18n/navigation";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { getSessionBlockReturn } from "@/lib/session/session-block-return";
import { withQuery } from "@/lib/with-query";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { getSession } from "@zoonk/core/users/get-session";
import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { MockClient } from "./mock-client";

type Props = PageProps<"/[lang]/mock/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Mock exam") };
}

function MockSkeleton() {
  return (
    <TaskSkeleton
      actions={<Skeleton className="h-11 w-28 shrink-0 rounded-lg" />}
      aside={
        <>
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-36 w-full" />
        </>
      }
      menu
      progress
      title={<Skeleton className="h-6 w-24" />}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="h-5.5 w-40 rounded-sm" />
        <Skeleton className="ml-auto h-3 w-16" />
      </div>
      <QuestionSkeleton options={5} />
    </TaskSkeleton>
  );
}

/**
 * Kept for the learner's browser, so a link's prefetch draws the mock; progress and plan writes
 * expire it. Its clocks run in the browser, so an older copy still ends a break on time.
 */
async function loadMock(blockId: string) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getMock(blockId);
}

async function MockContent({ params, searchParams }: Props) {
  const [{ blockId, lang }, query] = await Promise.all([params, searchParams]);

  const [result, tutor] = await Promise.all([loadMock(blockId), getTutorViewer()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={withQuery(`/mock/${blockId}`, query)} />;
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const { mock } = result;

  const sessionReturn = mock.sessionId
    ? getSessionBlockReturn({ query, sessionId: mock.sessionId })
    : { continueHref: "/today", search: "" };

  if (mock.status === "ready") {
    if (!mock.planItemId) {
      return (
        <NotFoundPage>
          <TaskNotFound />
        </NotFoundPage>
      );
    }

    redirect({ href: `/challenge/${mock.planItemId}${sessionReturn.search}`, locale: lang });
  }

  const continueHref =
    mock.purpose === "placement" && mock.goalId
      ? `/start/${mock.goalId}`
      : sessionReturn.continueHref;

  const againHref = mock.planItemId
    ? `/challenge/${mock.planItemId}${sessionReturn.search}`
    : MOCK_ENTRY_HREFS.choose;

  return (
    <MainLearnProvider>
      <DrawnMath content={mock}>
        <MockClient
          againHref={againHref}
          continueHref={continueHref}
          mock={mock}
          tutor={{ ...tutor, goalId: mock.goalId ?? tutor.goalId }}
        />
      </DrawnMath>
    </MainLearnProvider>
  );
}

export default function MockPage(props: Props) {
  return (
    <Suspense fallback={<MockSkeleton />}>
      <MockContent {...props} />
    </Suspense>
  );
}
