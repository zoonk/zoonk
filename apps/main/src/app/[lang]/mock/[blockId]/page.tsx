import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { AuthGateScreen } from "@zoonk/learner-web/components/auth-gate";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { StoryHostView } from "@zoonk/learner-web/components/session/story-host-view";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getAnswersHref } from "@zoonk/learner-web/lib/essays/answers-href";
import { getTutorViewer } from "@zoonk/learner-web/lib/learn/tutor-viewer";
import { MOCK_ENTRY_HREFS } from "@zoonk/learner-web/lib/mocks/mock-entry-hrefs";
import { getSessionBlockReturn } from "@zoonk/learner-web/lib/session/session-block-return";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { MockClient } from "./mock-client";
import { MockSkeleton } from "./mock-skeleton";

type Props = PageProps<"/[lang]/mock/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Mock exam") };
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

  const [result, tutor, currentGoalId] = await Promise.all([
    loadMock(blockId),
    getTutorViewer(),
    getActiveGoalId(),
  ]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/mock/${blockId}`, query }} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { mock } = result;

  const sessionReturn = mock.sessionId
    ? getSessionBlockReturn({ query, sessionId: mock.sessionId })
    : { continueHref: "/today", query: {}, search: "" };

  if (mock.status === "ready") {
    if (!mock.planItemId) {
      return <TaskNotFound />;
    }

    redirect({
      href: { pathname: `/challenge/${mock.planItemId}`, query: sessionReturn.query },
      locale: lang,
    });
  }

  const answersHrefs = Object.fromEntries(
    mock.essays.map(({ itemId, writing }) => [
      itemId,
      getAnswersHref({ currentGoalId, goalId: mock.goalId, writing }),
    ]),
  );

  return (
    <MainLearnProvider>
      <DrawnMath content={mock}>
        <StoryHostView>
          <MockClient
            againHref={MOCK_ENTRY_HREFS.choose}
            answersHrefs={answersHrefs}
            continueHref={sessionReturn.continueHref}
            mock={mock}
            tutor={{ ...tutor, goalId: mock.goalId ?? tutor.goalId }}
          />
        </StoryHostView>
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
