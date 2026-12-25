"use client";

import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useMemo } from "react";
import { LessonPlayerProvider } from "../lesson/lesson-player-provider";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import {
  type LessonPlayerAdapters,
  type PlayableLibraryLesson,
} from "../lesson/lesson-player-types";
import { PreviewAction } from "./preview-action";
import { missedAnswer, rightAnswer, shownPreviewStep } from "./preview-answers";
import { type PreviewState } from "./preview-catalog";
import { PREVIEW_LEARNER_ID, localAdapters } from "./preview-lesson";
import { PreviewLink } from "./preview-link";
import { VisitChoicesProvider } from "./visit-choices";

const ROUTES = {
  exit: "/",
  exitTo: null,
  mistakes: "/mistakes",
  nextLesson: null,
  seePlan: () => "/",
  signUp: "/",
  upgrade: "/",
} as const;

const WRITTEN_RIGHT: LessonStepCheckResult = {
  checked: true,
  correctAnswer: null,
  corrections: [],
  expected: null,
  feedback: null,
  isCorrect: true,
  keyPoints: null,
  savedMistake: false,
  score: 1,
  spelling: null,
};

function writtenMiss(keyPoints: string[], sampleAnswer: string): LessonStepCheckResult {
  return {
    ...WRITTEN_RIGHT,
    correctAnswer: sampleAnswer,
    feedback: "You named the effect but not what causes it.",
    isCorrect: false,
    keyPoints: keyPoints.map((text, index) => ({ met: index > 0, text })),
    savedMistake: true,
    score: 0.5,
  };
}

function previewAdapters({
  lesson,
  missed,
}: {
  lesson: PlayableLibraryLesson;
  missed: boolean;
}): LessonPlayerAdapters {
  const local = localAdapters(lesson);

  return {
    ...local,
    checkStep: (input) => {
      const step = lesson.steps.find((item) => item.id === input.stepId);

      if (
        step?.kind === "activity" &&
        (step.content.template === "speak" ||
          (step.content.template === "sketch" && input.practiceAction === "defer"))
      ) {
        const practiceStatus = input.practiceAction === "defer" ? "deferred" : "ready";

        const result: LessonStepCheckResult = {
          ...WRITTEN_RIGHT,
          checked: false,
          score: null,
          ...(input.practiceAction === "record" && step.content.template === "speak"
            ? { readings: { kind: "speak", transcript: step.content.fields.sample } }
            : { practiceStatus }),
        };

        return Promise.resolve({ result, status: "checked" });
      }

      if (step?.kind !== "typedAnswer") {
        return local.checkStep(input);
      }

      return Promise.resolve({
        result: missed
          ? writtenMiss(step.content.keyPoints, step.content.sampleAnswer)
          : WRITTEN_RIGHT,
        status: "checked",
      });
    },
    getLessonPictures: () => Promise.resolve([]),
    gradeSpokenAnswer: ({ stepId }) => {
      const step = lesson.steps.find((item) => item.id === stepId);
      const transcript = step?.kind === "spokenAnswer" ? step.content.targetText : "";

      return Promise.resolve({
        grade: {
          attemptId: crypto.randomUUID(),
          disputeId: null,
          explanation: null,
          isCorrect: true,
          score: 1,
          transcript,
          words: transcript
            .split(" ")
            .map((text) => ({ heard: null, status: "correct" as const, text })),
          wordsToPractice: [],
        },
        status: "graded",
      });
    },
  };
}

export function PlayerPreview({
  lesson,
  place,
  state,
}: {
  lesson: PlayableLibraryLesson;
  place?: LessonPlace;
  state: PreviewState;
}) {
  const missed = state === "missed";
  const adapters = useMemo(() => previewAdapters({ lesson, missed }), [lesson, missed]);
  const checks = state === "checked" || missed;
  const [first] = lesson.steps;

  if (!first) {
    return null;
  }

  const shown = missed ? missedAnswer(first) : rightAnswer(first);
  const firstAnswer = checks ? shown : null;
  const visible = { ...lesson, steps: lesson.steps.map(shownPreviewStep) };

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <LessonPlayerProvider
          adapters={adapters}
          firstAnswer={firstAnswer}
          key={`${lesson.id}:${state}`}
          lesson={visible}
          linkComponent={PreviewLink}
          place={place}
          routes={ROUTES}
          viewer={{ learnerId: PREVIEW_LEARNER_ID }}
        >
          <PreviewAction action="check" enabled={checks && first.kind !== "hook"} />
          <LessonPlayerShell />
        </LessonPlayerProvider>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
