"use client";

import {
  type MistakePracticeFeedback,
  MistakePracticeRun,
  type PracticeBatch,
} from "@zoonk/learn/mistakes/mistake-practice-run";
import {
  type QuestionTutorViewer,
  useQuestionTutor,
} from "@zoonk/learner-web/components/learn/use-question-tutor";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { requestCodeRun } from "@zoonk/learner-web/lib/code-runs/code-run-request";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { useLessonPlayerHref } from "@zoonk/learner-web/lib/lessons/use-lesson-player-href";
import { requestSpokenGrade } from "@zoonk/learner-web/lib/speech/spoken-answer-request";
import { SPOKEN_TAKE_REQUESTS } from "@zoonk/learner-web/lib/speech/spoken-take-requests";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import dynamic from "next/dynamic";
import { type ComponentProps, useEffect } from "react";
import {
  acknowledgeMistakeIdeasAction,
  finishMistakePracticeAction,
  loadMistakePracticeAction,
} from "./practice-actions";

function loadLessonPractice() {
  return import("@zoonk/player/lesson/lesson-practice-step");
}

const LessonPracticeStep = dynamic(() =>
  loadLessonPractice().then((module) => module.LessonPracticeStep),
);

function preloadLessons(practice: PracticeBatch["practice"]) {
  const lessons = practice.flatMap(({ lesson }) => (lesson ? [lesson] : []));

  if (lessons.length > 0) {
    void loadLessonPractice()
      .then(({ preloadLessonPractice }) =>
        lessons.forEach((lesson) => preloadLessonPractice(lesson)),
      )
      .catch(() => null);
  }
}

type RunProps = ComponentProps<typeof MistakePracticeRun>;

type PracticeScope = { blockId?: string; mockId?: string; skillId?: string };

/**
 * A link opens practice with the mistakes ready now; Back and forward keep the screen as it was. A
 * day's block (`blockId`) plays the mistakes it holds and ends back on Today. A mock's run names
 * only the mock: its goal is the sitting's, whichever goal is current.
 */
export function MistakePracticeClient({
  backHref,
  doneHref,
  goalId,
  practice,
  progress,
  roundId,
  scope,
  trueFalseLabels,
  tutor,
}: {
  backHref: string;
  /** A day's block goes on to the session's next stop, as the day's other blocks do. */
  doneHref?: string;
  goalId?: string;
  scope: PracticeScope;
  trueFalseLabels: RunProps["trueFalseLabels"];
  tutor: QuestionTutorViewer;
} & PracticeBatch) {
  const lessonHref = useLessonPlayerHref();
  const questionTutor = useQuestionTutor(tutor);
  const { bfcacheId } = useRouter();
  const { blockId, mockId, skillId } = scope;
  const run = mockId ? { mockId } : { blockId, goalId, skillId };

  useEffect(() => preloadLessons(practice), [practice]);

  return (
    <MistakePracticeRun
      actions={{
        acknowledgeIdeas: (ideas) =>
          noteAppWrite(
            acknowledgeMistakeIdeasAction({ ...run, ...ideas, timeZone: getLocalTimeZone() }),
          ),
        again: async () => {
          const batch = await loadMistakePracticeAction({ ...run, timeZone: getLocalTimeZone() });

          if (batch) {
            preloadLessons(batch.practice);
          }

          return batch;
        },
        answer: ({ mistakeId, roundId: currentRound, runAnswerIds, ...answer }) =>
          postToApp<MistakePracticeFeedback | "stale">({
            body: {
              ...answer,
              run: { ...run, answerIds: runAnswerIds, roundId: currentRound },
              timeZone: getLocalTimeZone(),
            },
            path: `/api/me/mistakes/${encodeURIComponent(mistakeId)}/answers`,
          }),
        finish: (finish) =>
          finishMistakePracticeAction({
            ...run,
            ...finish,
            ended: true,
            includeAllFormats: true,
            timeZone: getLocalTimeZone(),
          }),
        record: async ({
          audio,
          durationMs,
          micStartupMs,
          stepId,
          mistakeId,
          attemptId,
          roundId: currentRound,
          runAnswerIds,
          practiceDurationMs,
        }) => {
          const outcome = await requestSpokenGrade({
            attemptId,
            audio,
            durationMs,
            micStartupMs,
            practice: {
              ...run,
              answerIds: runAnswerIds,
              mistakeId,
              practiceDurationMs,
              roundId: currentRound,
            },
            stepId,
            studySessionId: null,
          });

          if (outcome.status !== "graded") {
            return outcome;
          }

          return outcome.grade.practice
            ? { feedback: outcome.grade.practice, grade: outcome.grade, status: "graded" }
            : { status: "failed" };
        },
        savePlace: (input) =>
          postToApp({
            body: { ...run, ...input, timeZone: getLocalTimeZone() },
            keepalive: true,
            path: "/api/me/mistake-practice/place",
          }),
        spokenTakes: SPOKEN_TAKE_REQUESTS,
      }}
      backHref={backHref}
      buddy={tutor.buddy}
      dayBlock={Boolean(blockId)}
      doneHref={doneHref}
      key={bfcacheId}
      lessonHref={lessonHref}
      practice={practice}
      progress={progress}
      roundId={roundId}
      renderLesson={(props) => <LessonPracticeStep {...props} runCode={requestCodeRun} />}
      trueFalseLabels={trueFalseLabels}
      tutor={questionTutor}
    />
  );
}
