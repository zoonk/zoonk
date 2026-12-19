import { AuthGateScreen } from "@/components/auth-gate";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { MainStoryHost } from "@/components/session/main-story-host";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { redirect } from "@/i18n/navigation";
import { getTutorAsker } from "@/lib/learn/tutor-viewer";
import { readBlockSkip } from "@/lib/session/read-stop-skip";
import { getSessionBlockReturn } from "@/lib/session/session-block-return";
import { getGoalsCacheTag, getUserProgressCacheTag } from "@zoonk/core/cache/tags";
import { getCheckpoint } from "@zoonk/core/checkpoints/get-checkpoint";
import {
  type OpenLanguageCheckpointCallResult,
  openLanguageCheckpointCall,
} from "@zoonk/core/language/conversations/start-language-conversation";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { Suspense } from "react";
import { CheckpointClient } from "./checkpoint-client";
import { CheckpointSkeleton } from "./checkpoint-skeleton";
import { LazyCallClient } from "./lazy-call-client";

type Props = PageProps<"/[lang]/checkpoint/[blockId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Challenge") };
}

/** Kept for the learner's browser, so a link's prefetch draws a duel or another challenge; progress and plan writes expire it. */
async function loadCheckpoint(blockId: string) {
  "use cache: private";

  const session = await getSession();

  if (session) {
    cacheTag(getUserProgressCacheTag(session.user.id), getGoalsCacheTag(session.user.id));
  }

  return getCheckpoint(blockId);
}

/** A call opens on its own screen, so the checkpoint's questions aren't read for it. */
function isCallScreen(status: OpenLanguageCheckpointCallResult["status"]) {
  return status === "ready" || status === "notStarted" || status === "preparing";
}

async function CheckpointContent({ params, searchParams }: Props) {
  const [{ blockId, lang }, query] = await Promise.all([params, searchParams]);

  // Its read is cached for the learner's browser, so a link's prefetch draws the call.
  const callRead = openLanguageCheckpointCall(blockId);

  const [call, tutor, session, skip, profile, checkpointRead] = await Promise.all([
    callRead,
    getTutorAsker(),
    getSession(),
    readBlockSkip(blockId),
    getLearningProfile(),
    callRead.then((opened) => (isCallScreen(opened.status) ? null : loadCheckpoint(blockId))),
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
          <LazyCallClient
            key={blockId + call.status}
            page={page}
            source={{ blockId, kind: "checkpoint" }}
            tutor={tutor}
            userId={session.user.id}
          />
        </TaskStudyBlockSkip>
      </MainLearnProvider>
    );
  }

  const result = checkpointRead ?? (await loadCheckpoint(blockId));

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

export default function CheckpointPage(props: Props) {
  return (
    <Suspense fallback={<CheckpointSkeleton />}>
      <CheckpointContent {...props} />
    </Suspense>
  );
}
