import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { redirect } from "@/i18n/navigation";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { MOCK_ENTRY_HREFS } from "@/lib/mocks/mock-entry-hrefs";
import { getSessionBlockReturn } from "@/lib/session/session-block-return";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { getSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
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

  const [result, tutor] = await Promise.all([loadMock(blockId), getTutorViewer()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/mock/${blockId}`, query }} />;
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
    : { continueHref: "/today", query: {}, search: "" };

  if (mock.status === "ready") {
    if (!mock.planItemId) {
      return (
        <NotFoundPage>
          <TaskNotFound />
        </NotFoundPage>
      );
    }

    redirect({
      href: { pathname: `/challenge/${mock.planItemId}`, query: sessionReturn.query },
      locale: lang,
    });
  }

  const continueHref =
    mock.purpose === "placement" && mock.goalId
      ? `/start/${mock.goalId}`
      : sessionReturn.continueHref;

  return (
    <MainLearnProvider>
      <DrawnMath content={mock}>
        <StoryHostView>
          <MockClient
            againHref={MOCK_ENTRY_HREFS.choose}
            continueHref={continueHref}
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
    <>
      <PageStyles file="[lang]/mock/[blockId]/page.tsx" />
      <Suspense fallback={<MockSkeleton />}>
        <MockContent {...props} />
      </Suspense>
    </>
  );
}
