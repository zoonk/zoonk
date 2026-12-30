"use client";

import { type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useStopTitle } from "@zoonk/learn/_components/stop-copy";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { useBlockTitle } from "@zoonk/learn/session/use-block-copy";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type QuestionTutorViewer } from "../components/learn/use-question-tutor";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { useRouter } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { useLessonPlayerHref } from "../lib/lessons/use-lesson-player-href";
import { type ShownStop } from "../lib/session/read-stop-skip";
import { sendStudyAnswer } from "../lib/session/study-answer-request";
import { finishStudyBlockAction } from "../lib/session/study-session-actions";
import { useContinueStudy } from "../lib/session/use-study-navigation";
import { setLeftHandedAction } from "../settings/appearance-actions";
import { LazyPlayBlock } from "./lazy-play-block";
import { LazyQuestionBlock, LazyScreenBlock } from "./lazy-session-parts";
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
  const stopTitle = useStopTitle();
  const blockTitle = useBlockTitle();
  const ids = { blockId: detail.block.id, sessionId };
  const firstUnanswered = detail.questions.find((question) => question.answered === null);
  const Block = firstUnanswered?.screen ? LazyScreenBlock : LazyQuestionBlock;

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
      <Block
        actions={{
          answer: (input) => sendStudyAnswer({ ...ids, ...input }),
          continueSession: continueStudy,
          finish: () => finish(),
          refresh: () => router.refresh(),
        }}
        detail={detail}
        exitHref={SESSION_EXIT_HREF}
        key={`${detail.block.id}:${firstUnanswered?.itemId ?? "answered"}`}
        lessonHref={lessonHref}
        sessionId={sessionId}
        title={title}
        viewer={tutor}
      />
    </TaskStudyBlockSkip>
  );
}
