"use client";

import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useStopTitle } from "@zoonk/learn/_components/stop-copy";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { GoalStory } from "@zoonk/learn/session/story/session-story";
import { type StoryEnd } from "@zoonk/learn/session/story/story";
import {
  type QuestionTutorViewer,
  useQuestionTutor,
} from "@zoonk/learner-web/components/learn/use-question-tutor";
import { GoalUpNext } from "@zoonk/learner-web/components/session/goal-up-next";
import { TaskStudyBlockSkip } from "@zoonk/learner-web/components/session/task-study-block-skip";
import { redirect, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { type LearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";
import { useLessonPlayerHref } from "@zoonk/learner-web/lib/lessons/use-lesson-player-href";
import { type ShownStop } from "@zoonk/learner-web/lib/session/read-stop-skip";
import { forgetHandedStory, readHandedStory } from "@zoonk/learner-web/lib/session/story-handoff";
import { sendStudyAnswer } from "@zoonk/learner-web/lib/session/study-answer-request";
import { finishStudyBlockAction } from "@zoonk/learner-web/lib/session/study-session-actions";
import { useContinueStudy } from "@zoonk/learner-web/lib/session/use-study-navigation";
import { useCanSayIt } from "@zoonk/player/lesson/can-say-it";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type ComponentProps, useEffect } from "react";
import { LazySessionSayIt, SayItStepPreload } from "./lazy-say-it-step";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionBlockClient({
  detail,
  offer,
  sessionId,
  stop,
  tutor,
}: {
  detail: StudyBlockDetail;
  offer: ShownStop | null;
  sessionId: string;
  /** The stop these questions are; null for questions outside what the goal has next. */
  stop: GoalStop | null;
  tutor: QuestionTutorViewer;
}) {
  const continueStudy = useContinueStudy();
  const router = useRouter();
  const lessonHref = useLessonPlayerHref();
  const questionTutor = useQuestionTutor(tutor);
  const stopTitle = useStopTitle();
  const ids = { blockId: detail.block.id, sessionId };
  const firstUnanswered = detail.questions.find((question) => question.answered === null)?.itemId;
  const canSayIt = useCanSayIt();

  return (
    <TaskStudyBlockSkip offer={offer}>
      <SayItStepPreload holdsSayIt={canSayIt && detail.sayIt !== null} />
      <QuestionBlock
        actions={{
          answer: (input) => sendStudyAnswer({ ...ids, ...input }),
          continueSession: continueStudy,
          // Expiring the router's pages would draw the screen again over the moment, so it's noted for later.
          finish: () =>
            noteAppWrite(finishStudyBlockAction({ ...ids, timeZone: getLocalTimeZone() })),
          refresh: () => router.refresh(),
        }}
        buddy={tutor.buddy}
        detail={detail}
        exitHref={SESSION_EXIT_HREF}
        key={`${detail.block.id}:${firstUnanswered ?? "answered"}`}
        lessonHref={lessonHref}
        renderSayIt={
          canSayIt
            ? (props) => <LazySessionSayIt {...props} {...ids} refresh={() => router.refresh()} />
            : undefined
        }
        // A practice is named by what it asks about, as on every platform.
        title={stop && stop.kind !== "practice" ? stopTitle(stop) : null}
        tutor={questionTutor}
      />
    </TaskStudyBlockSkip>
  );
}

/** The story a tap handed over plays once here; the page it's on keeps it while it stays open. */
function useHandedStory(storyId: string | null): CompletionStory | null {
  const story = useFirstValue(readHandedStory(storyId));

  useEffect(() => {
    if (storyId) {
      forgetHandedStory(storyId);
    }
  }, [storyId]);

  return story;
}

type UpNextProps = Omit<ComponentProps<typeof GoalUpNext>, "goalId" | "next" | "stop" | "story">;

/**
 * Up next for a goal. A story a tap handed over (`storyId`) plays before it, and the story of the
 * finished task the address names (`readback`) is read back, still. Without a next stop the story
 * goes on to Today.
 */
export function SessionNextClient({
  buddy,
  goalId,
  next,
  readback = null,
  stop,
  storyId,
  ...facts
}: UpNextProps & {
  buddy: LearnerBuddy;
  goalId: string;
  readback?: CompletionStory | null;
  storyId: string | null;
} & ({ next: GoalNext; stop: GoalStop } | { next?: undefined; stop?: undefined })) {
  const router = useRouter();
  const locale = useAppLocale();
  const handed = useHandedStory(storyId);
  const story = handed ?? readback;

  // A story handed over in another tab, or before a reload, isn't here: what's next is Today.
  if (!story && !next) {
    redirect({ href: SESSION_EXIT_HREF, locale });
  }

  const toToday = () => {
    router.replace(SESSION_EXIT_HREF);
    return Promise.resolve(true);
  };

  const upNext = next
    ? (end: StoryEnd | null) => (
        <GoalUpNext {...facts} goalId={goalId} next={next} rereads stop={stop} story={end} />
      )
    : undefined;

  if (!story) {
    return upNext?.(null);
  }

  return (
    <GoalStory
      beats={story.beats}
      buddy={buddy}
      exitHref={SESSION_EXIT_HREF}
      live={handed !== null}
      onDone={toToday}
      renderEnd={upNext}
    />
  );
}
