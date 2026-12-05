"use client";

import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { SpeechPlayerProvider, type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { LessonPlayerProvider } from "../lesson/lesson-player-provider";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import {
  type LessonPlayerAdapters,
  type PlayableLibraryLesson,
} from "../lesson/lesson-player-types";
import { type PlayerLinkComponent } from "../player-context";
import { missedAnswer, rightAnswer } from "./preview-answers";
import { type PreviewState } from "./preview-catalog";
import { PREVIEW_LEARNER_ID, localAdapters } from "./preview-lesson";

function PreviewLink({
  "aria-keyshortcuts": keyShortcuts,
  children,
  className,
  href,
  onClick,
  ref,
}: Parameters<PlayerLinkComponent>[0]) {
  return (
    <a
      aria-keyshortcuts={keyShortcuts}
      className={className}
      href={href}
      // oxlint-disable-next-line zoonk/held-press-control -- The client-rendered preview keeps link semantics while suppressing navigation.
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
      ref={ref}
    >
      {children}
    </a>
  );
}

const noVoice: VoiceText = () => Promise.resolve({ limit: null, status: "failed" });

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

function CheckPreviewAnswer({ enabled }: { enabled: boolean }) {
  const { actions } = useLessonPlayer();
  const checked = useRef(false);
  const check = useEffectEvent(actions.check);

  useEffect(() => {
    if (enabled && !checked.current) {
      checked.current = true;
      check();
    }
  }, [enabled]);

  return null;
}

export function PlayerPreview({
  lesson,
  state,
}: {
  lesson: PlayableLibraryLesson;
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

  return (
    <SpeechPlayerProvider voice={noVoice}>
      <LessonPlayerProvider
        adapters={adapters}
        firstAnswer={firstAnswer}
        key={`${lesson.id}:${state}`}
        lesson={lesson}
        linkComponent={PreviewLink}
        routes={ROUTES}
        viewer={{ learnerId: PREVIEW_LEARNER_ID }}
      >
        <CheckPreviewAnswer enabled={checks && first.kind !== "hook"} />
        <LessonPlayerShell />
      </LessonPlayerProvider>
    </SpeechPlayerProvider>
  );
}
