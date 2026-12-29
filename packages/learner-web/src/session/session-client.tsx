"use client";

import { type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useStopTitle } from "@zoonk/learn/_components/stop-copy";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { QuestionBlock } from "@zoonk/learn/session/question-block/question-block";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { GoalStory } from "@zoonk/learn/session/story/session-story";
import { type StoryEnd } from "@zoonk/learn/session/story/story";
import { getShownBeats } from "@zoonk/learn/session/story/story-beats";
import { useBlockTitle } from "@zoonk/learn/session/use-block-copy";
import { useCanSayIt } from "@zoonk/player/lesson/can-say-it";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type ComponentProps, useEffect } from "react";
import { type QuestionTutorViewer, useQuestionTutor } from "../components/learn/use-question-tutor";
import { GoalUpNext } from "../components/session/goal-up-next";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { redirect, useRouter } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { type LearnerBuddy } from "../lib/learn/learner-buddy";
import { useLessonPlayerHref } from "../lib/lessons/use-lesson-player-href";
import { type ShownStop } from "../lib/session/read-stop-skip";
import { forgetHandedStory, readHandedStory } from "../lib/session/story-handoff";
import { sendStudyAnswer } from "../lib/session/study-answer-request";
import { finishStudyBlockAction } from "../lib/session/study-session-actions";
import { useContinueStudy } from "../lib/session/use-study-navigation";
import { setLeftHandedAction } from "../settings/appearance-actions";
import { LazyPlayBlock } from "./lazy-play-block";
import { LazySessionSayIt, SayItStepPreload } from "./lazy-say-it-step";
import { SESSION_EXIT_HREF } from "./session-exit";

export function SessionBlockClient({
  detail,
  leftHanded,
  offer,
  sessionId,
  stop,
  tutor,
}: {
  detail: StudyBlockDetail;
  leftHanded: boolean;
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
  const blockTitle = useBlockTitle();
  const ids = { blockId: detail.block.id, sessionId };
  const firstUnanswered = detail.questions.find((question) => question.answered === null)?.itemId;
  const canSayIt = useCanSayIt();

  // Expiring the router's pages would draw the screen again over the moment, so it's noted for later.
  const finish = (played?: PlayedSet) =>
    noteAppWrite(finishStudyBlockAction({ ...ids, played, timeZone: getLocalTimeZone() }));

  // A practice is named by what it asks about, as on every platform.
  const title = stop && stop.kind !== "practice" ? stopTitle(stop) : null;

  if (detail.play) {
    return (
      <TaskStudyBlockSkip offer={offer}>
        <LazyPlayBlock
          block={detail.block}
          buddy={tutor.buddy}
          continueSession={continueStudy}
          exitHref={SESSION_EXIT_HREF}
          finish={finish}
          key={detail.block.id}
          leftHanded={leftHanded}
          saveLeftHanded={setLeftHandedAction}
          score={detail.play}
          title={title ?? blockTitle(detail.block)}
        />
      </TaskStudyBlockSkip>
    );
  }

  return (
    <TaskStudyBlockSkip offer={offer}>
      <SayItStepPreload holdsSayIt={canSayIt && detail.sayIt !== null} />
      <QuestionBlock
        actions={{
          answer: (input) => sendStudyAnswer({ ...ids, ...input }),
          continueSession: continueStudy,
          finish: () => finish(),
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
        title={title}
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
 * goes on to Learn.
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

  // A story handed over in another tab, or before a reload, isn't here: what's next is Learn.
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
      beats={getShownBeats(story.beats)}
      buddy={buddy}
      exitHref={SESSION_EXIT_HREF}
      live={handed !== null}
      onDone={toToday}
      renderEnd={upNext}
    />
  );
}
