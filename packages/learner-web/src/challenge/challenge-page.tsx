import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getChallenge } from "@zoonk/core/checkpoints/get-challenge";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { STUDY_SESSION_PARAM } from "../lib/lessons/lesson-player-params";
import { readStopSkip } from "../lib/session/read-stop-skip";
import { ChallengeClient } from "./challenge-client";
import { ChallengeSkeleton } from "./challenge-skeleton";

type Props = RouteProps<"planItemId">;

export async function getChallengeMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

type Query = Record<string, string | string[] | undefined>;

function readParam(query: Query, name: string): string | null {
  const value = query[name];
  return typeof value === "string" ? value : null;
}

/** Kept for the learner's browser, so a link's prefetch draws the challenge; progress and plan writes expire it. */
async function loadChallenge(planItemId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getChallenge({ input: {}, planItemId });
}

async function ChallengeContent({ params, searchParams }: Props) {
  const [{ lang, planItemId }, query] = await Promise.all([params, searchParams]);
  const result = await loadChallenge(planItemId);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/challenge/${planItemId}`, query }} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { challenge } = result;
  const sessionId = readParam(query, STUDY_SESSION_PARAM);

  if (challenge.call && challenge.blockId && challenge.status !== "done" && !challenge.locked) {
    redirect({
      href: {
        pathname: `/checkpoint/${challenge.blockId}`,
        query: sessionId ? { [STUDY_SESSION_PARAM]: sessionId } : "",
      },
      locale: lang,
    });
  }

  const [skip, profile] = await Promise.all([
    readStopSkip((stop) => stop.planItemId === planItemId),
    getLearningProfile(),
  ]);

  return (
    <MainLearnProvider>
      <TaskStudyBlockSkip offer={skip}>
        <ChallengeClient
          challenge={challenge}
          sessionId={sessionId}
          soundsEnabled={profile?.soundsEnabled ?? true}
        />
      </TaskStudyBlockSkip>
    </MainLearnProvider>
  );
}

export function ChallengePage(props: Props) {
  return (
    <Suspense fallback={<ChallengeSkeleton />}>
      <ChallengeContent {...props} />
    </Suspense>
  );
}
