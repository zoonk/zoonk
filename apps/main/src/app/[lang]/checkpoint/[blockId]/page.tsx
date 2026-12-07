import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { MainStoryHost } from "@/components/session/main-story-host";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { redirect } from "@/i18n/navigation";
import { getTutorAsker } from "@/lib/learn/tutor-viewer";
import { readStudyBlockSkip } from "@/lib/session/read-study-block-skip";
import { getSessionBlockReturn } from "@/lib/session/session-block-return";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getCheckpoint } from "@zoonk/core/checkpoints/get-checkpoint";
import { openLanguageCheckpointCall } from "@zoonk/core/language/conversations/start-language-conversation";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { CheckpointCallClient, CheckpointCallPreviewClient } from "./checkpoint-call-client";
import { CheckpointClient } from "./checkpoint-client";
import { CheckpointSkeleton } from "./checkpoint-skeleton";

type Props = PageProps<"/[lang]/checkpoint/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

/** Kept for the learner's browser, so a link's prefetch draws a duel or the week's challenge; progress and plan writes expire it. */
async function loadCheckpoint(blockId: string) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getCheckpoint(blockId);
}

async function CheckpointContent({ params, searchParams }: Props) {
  const [{ blockId, lang }, query] = await Promise.all([params, searchParams]);

  // Its read is cached for the learner's browser, so a link's prefetch draws the call.
  const [call, tutor, session, skip] = await Promise.all([
    openLanguageCheckpointCall(blockId),
    getTutorAsker(),
    getSession(),
    readStudyBlockSkip(isUuid(blockId) ? blockId : null, (block) => block.kind === "checkpoint"),
  ]);

  if (call.status === "earlierFirst") {
    redirect({ href: "/today", locale: lang });
  }

  if (call.status === "ready") {
    redirect({ href: `/conversation/${call.conversationId}`, locale: lang });
  }

  if (call.status === "notStarted" && session) {
    return (
      <MainLearnProvider>
        <TaskStudyBlockSkip noun="call" offer={skip}>
          <CheckpointCallPreviewClient
            blockId={blockId}
            intro={call.intro}
            tutor={tutor}
            userId={session.user.id}
          />
        </TaskStudyBlockSkip>
      </MainLearnProvider>
    );
  }

  if (call.status === "preparing") {
    return (
      <MainLearnProvider>
        <TaskStudyBlockSkip noun="call" offer={skip}>
          <CheckpointCallClient
            blockId={blockId}
            challenge={call.challenge}
            unitTitle={call.unitTitle}
          />
        </TaskStudyBlockSkip>
      </MainLearnProvider>
    );
  }

  const [result, profile] = await Promise.all([loadCheckpoint(blockId), getLearningProfile()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: `/checkpoint/${blockId}`, query }} />;
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const { checkpoint } = result;
  const sessionReturn = getSessionBlockReturn({ query, sessionId: checkpoint.sessionId });

  if (
    call.status === "plusRequired" ||
    checkpoint.status === "pending" ||
    (checkpoint.status === "skipped" && !checkpoint.endedWithoutQuestions)
  ) {
    if (!checkpoint.planItemId) {
      return (
        <NotFoundPage>
          <TaskNotFound />
        </NotFoundPage>
      );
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

export default function CheckpointPage(props: Props) {
  return (
    <Suspense fallback={<CheckpointSkeleton />}>
      <CheckpointContent {...props} />
    </Suspense>
  );
}
