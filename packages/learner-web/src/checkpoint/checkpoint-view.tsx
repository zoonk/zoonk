import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getCheckpoint } from "@zoonk/core/checkpoints/get-checkpoint";
import { openLanguageCheckpointCall } from "@zoonk/core/language/conversations/start-language-conversation";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type Preview } from "@zoonk/learn/language/conversation/call-preview";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Fragment, type ReactNode, Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { MainStoryHost } from "../components/session/main-story-host";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { redirect } from "../i18n/navigation";
import { getTutorAsker } from "../lib/learn/tutor-viewer";
import { readBlockSkip } from "../lib/session/read-stop-skip";
import { getSessionBlockReturn } from "../lib/session/session-block-return";
import { CheckpointClient } from "./checkpoint-client";
import { CheckpointSkeleton } from "./checkpoint-skeleton";

/** The page of a checkpoint that is a live call. */
type CheckpointCall = {
  page: Preview;
  source: { blockId: string; kind: "checkpoint" };
  tutor: Awaited<ReturnType<typeof getTutorAsker>>;
  userId: string;
};

type Props = {
  params: Promise<{ blockId: string; lang: string }>;
  renderCall: (call: CheckpointCall) => ReactNode;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function getCheckpointMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

/** Kept for the learner's browser, so a link's prefetch draws a duel or another challenge; progress and plan writes expire it. */
async function loadCheckpoint(blockId: string) {
  "use cache: private";

  const session = await getLearnerSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getCheckpoint(blockId);
}

async function CheckpointContent({ params, renderCall, searchParams }: Props) {
  const [{ blockId, lang }, query] = await Promise.all([params, searchParams]);

  // Its read is cached for the learner's browser, so a link's prefetch draws the call.
  const [call, tutor, session, skip] = await Promise.all([
    openLanguageCheckpointCall(blockId),
    getTutorAsker(),
    getLearnerSession(),
    readBlockSkip(blockId),
  ]);

  if (call.status === "ready") {
    redirect({ href: `/conversation/${call.conversationId}`, locale: lang });
  }

  if ((call.status === "notStarted" || call.status === "preparing") && session) {
    const page =
      call.status === "preparing"
        ? { intro: null, title: call.unitTitle, topics: call.topics ?? [] }
        : { intro: call.intro, title: call.intro.title, topics: [] };

    return (
      <MainLearnProvider>
        <TaskStudyBlockSkip offer={skip}>
          <Fragment key={call.status}>
            {renderCall({
              page,
              source: { blockId, kind: "checkpoint" },
              tutor,
              userId: session.user.id,
            })}
          </Fragment>
        </TaskStudyBlockSkip>
      </MainLearnProvider>
    );
  }

  const [result, profile] = await Promise.all([loadCheckpoint(blockId), getLearningProfile()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/checkpoint/${blockId}`, query }} />;
  }

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { checkpoint } = result;
  const sessionReturn = getSessionBlockReturn({ query, sessionId: checkpoint.sessionId });

  if (
    call.status === "plusRequired" ||
    (checkpoint.status === "skipped" && !checkpoint.endedWithoutQuestions)
  ) {
    if (!checkpoint.planItemId) {
      return <TaskNotFound />;
    }

    redirect({
      href: { pathname: `/challenge/${checkpoint.planItemId}`, query: sessionReturn.query },
      locale: lang,
    });
  }

  if (checkpoint.mock) {
    redirect({ href: { pathname: `/mock/${blockId}`, query: sessionReturn.query }, locale: lang });
  }

  return (
    <MainLearnProvider>
      <TaskStudyBlockSkip offer={skip}>
        <DrawnMath content={checkpoint}>
          <MainStoryHost buddy={tutor.buddy} soundsEnabled={profile?.soundsEnabled ?? true}>
            <CheckpointClient
              buddy={tutor.buddy}
              checkpoint={checkpoint}
              continueHref={sessionReturn.continueHref}
              soundsEnabled={profile?.soundsEnabled ?? true}
            />
          </MainStoryHost>
        </DrawnMath>
      </TaskStudyBlockSkip>
    </MainLearnProvider>
  );
}

export function CheckpointView(props: Props) {
  return (
    <Suspense fallback={<CheckpointSkeleton />}>
      <CheckpointContent {...props} />
    </Suspense>
  );
}
