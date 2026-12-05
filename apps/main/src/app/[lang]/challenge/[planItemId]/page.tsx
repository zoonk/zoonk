import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { redirect } from "@/i18n/navigation";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { readStudyBlockSkip } from "@/lib/session/read-study-block-skip";
import { withQuery } from "@/lib/with-query";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getChallenge } from "@zoonk/core/checkpoints/get-challenge";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getSession } from "@zoonk/core/users/get-session";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { ChallengeClient } from "./challenge-client";
import { MOVED_PARAM } from "./challenge-params";
import { ChallengeSkeleton } from "./challenge-skeleton";

type Props = PageProps<"/[lang]/challenge/[planItemId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

type Query = Record<string, string | string[] | undefined>;

function readParam(query: Query, name: string): string | null {
  const value = query[name];
  return typeof value === "string" ? value : null;
}

/** Kept for the learner's browser, so a link's prefetch draws the challenge; progress and plan writes expire it. */
async function loadChallenge({
  movedBy,
  planItemId,
}: {
  movedBy: string | null;
  planItemId: string;
}) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getChallenge({ input: {}, movedBy, planItemId });
}

async function ChallengeContent({ params, searchParams }: Props) {
  const [{ lang, planItemId }, query] = await Promise.all([params, searchParams]);
  const movedBy = readParam(query, MOVED_PARAM);
  const result = await loadChallenge({ movedBy, planItemId });

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={withQuery(`/challenge/${planItemId}`, query)} />;
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const { challenge } = result;
  const sessionId = readParam(query, STUDY_SESSION_PARAM);

  if (challenge.call && challenge.blockId && challenge.status !== "done" && !challenge.locked) {
    redirect({
      href: `/checkpoint/${challenge.blockId}${sessionId ? `?${STUDY_SESSION_PARAM}=${sessionId}` : ""}`,
      locale: lang,
    });
  }

  const [skip, profile] = await Promise.all([
    readStudyBlockSkip(challenge.blockId, (block) => block.planItemId === planItemId),
    getLearningProfile(),
  ]);

  return (
    <MainLearnProvider>
      <TaskStudyBlockSkip offer={skip}>
        <ChallengeClient
          challenge={challenge}
          moved={movedBy ? { changeId: movedBy, effect: result.moved ?? null } : null}
          sessionId={sessionId}
          soundsEnabled={profile?.soundsEnabled ?? true}
        />
      </TaskStudyBlockSkip>
    </MainLearnProvider>
  );
}

export default function ChallengePage(props: Props) {
  return (
    <Suspense fallback={<ChallengeSkeleton />}>
      <ChallengeContent {...props} />
    </Suspense>
  );
}
