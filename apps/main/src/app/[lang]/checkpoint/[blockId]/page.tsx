import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { MainStoryHost } from "@/components/session/main-story-host";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { redirect } from "@/i18n/navigation";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { readStudyBlockSkip } from "@/lib/session/read-study-block-skip";
import { getSessionBlockReturn } from "@/lib/session/session-block-return";
import { withQuery } from "@/lib/with-query";
import { getCheckpoint } from "@zoonk/core/checkpoints/get-checkpoint";
import { openLanguageCheckpointCall } from "@zoonk/core/language/conversations/start-language-conversation";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getSession } from "@zoonk/core/users/get-session";
import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckpointCallClient, CheckpointCallPreviewClient } from "./checkpoint-call-client";
import { CheckpointClient } from "./checkpoint-client";

type Props = PageProps<"/[lang]/checkpoint/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

function CheckpointSkeleton() {
  return (
    <TaskSkeleton
      aside={
        <>
          <Skeleton className="size-26 rounded-full" />
          <Skeleton className="h-2 w-full rounded-xs" />
          <Skeleton className="h-3 w-3/4" />
        </>
      }
      progress
      title={<Skeleton className="h-4 w-28" />}
    >
      <QuestionSkeleton />
    </TaskSkeleton>
  );
}

async function CheckpointContent({ params, searchParams }: Props) {
  const [{ blockId, lang }, query] = await Promise.all([params, searchParams]);

  // Its read is cached for the learner's browser, so a link's prefetch draws the call.
  const [call, buddy, session, skip] = await Promise.all([
    openLanguageCheckpointCall(blockId),
    getLearnerBuddy(),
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
            buddy={buddy}
            intro={call.intro}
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

  // A duel or the week's challenge is the learner's own and reads as of today: render per request.
  await connection();
  const [result, profile] = await Promise.all([getCheckpoint(blockId), getLearningProfile()]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={withQuery(`/checkpoint/${blockId}`, query)} />;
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

    redirect({ href: `/challenge/${checkpoint.planItemId}${sessionReturn.search}`, locale: lang });
  }

  if (checkpoint.mock) {
    redirect({ href: `/mock/${blockId}${sessionReturn.search}`, locale: lang });
  }

  return (
    <MainLearnProvider>
      <TaskStudyBlockSkip offer={skip}>
        <DrawnMath content={checkpoint}>
          <MainStoryHost buddy={buddy} soundsEnabled={profile?.soundsEnabled ?? true}>
            <CheckpointClient
              buddy={buddy}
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
