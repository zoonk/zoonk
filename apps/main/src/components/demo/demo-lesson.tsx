"use client";

import { Link } from "@/i18n/navigation";
import {
  type PlayableLibraryLesson,
  type PlayableTeachingStepOf,
} from "@zoonk/core/lesson-player/playable-lesson";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { SpeechPlayerProvider, type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { useLessonPlayer } from "@zoonk/player/lesson/lesson-player-context";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { rightAnswer } from "@zoonk/player/preview/preview-answers";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { type DemoLessonStory, type DemoQuestion } from "./demo-exam-lesson";

const noVoice: VoiceText = () => Promise.resolve({ limit: null, status: "failed" });

function toStep(question: DemoQuestion, position: number): PlayableTeachingStepOf<"check"> {
  const content = parseStepContent("check", {
    basis: null,
    options: question.options.map((text, index) => ({
      id: `option-${index}`,
      isCorrect: index === 0,
      reason: question.feedback[index],
      text,
    })),
    question: question.question,
  });

  return {
    citation: null,
    content,
    id: `demo-step-${position}`,
    image: null,
    imagePending: false,
    kind: "check",
    marks: null,
    position,
    skillId: null,
  };
}

type DemoLessonProps = {
  answered: boolean;
  back: string;
  language: string;
  lesson: DemoLessonStory;
};

/** With `answered`, the first question shows as just answered right: a missed one, back again. */
function CheckFirstAnswer({ enabled }: { enabled: boolean }) {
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

function DemoLessonPlayer({ answered, back, language, lesson }: DemoLessonProps) {
  const playable = useMemo(
    (): PlayableLibraryLesson => ({
      canDo: null,
      chapter: null,
      description: lesson.title,
      estimatedMinutes: 3,
      id: "demo-lesson",
      language,
      level: "beginner",
      skills: [],
      steps: lesson.questions.map((question, index) => toStep(question, index)),
      summary: null,
      targetLanguage: null,
      title: lesson.title,
    }),
    [language, lesson],
  );

  const adapters = useMemo(() => localAdapters(playable), [playable]);
  const [first] = playable.steps;
  const firstAnswer = answered && first ? rightAnswer(first) : null;

  return (
    <SpeechPlayerProvider voice={noVoice}>
      <LessonPlayerProvider
        adapters={adapters}
        firstAnswer={firstAnswer}
        lesson={playable}
        linkComponent={Link}
        routes={{
          exit: back,
          exitTo: null,
          mistakes: back,
          nextLesson: null,
          seePlan: () => `${back}#goal`,
          signUp: "/start",
          upgrade: "/pricing",
        }}
        viewer={{ learnerId: PREVIEW_LEARNER_ID }}
      >
        <CheckFirstAnswer enabled={firstAnswer !== null} />
        <LessonPlayerShell />
      </LessonPlayerProvider>
    </SpeechPlayerProvider>
  );
}

/**
 * A short lesson in the real player, graded on the device with nothing saved. Its ✕ and its end
 * return to the page the visitor came from, at its goal box. A run draws fresh ids as it starts,
 * which a prerender can't, so it starts on the device.
 */
export function DemoLesson(props: DemoLessonProps) {
  const mounted = useIsMounted();
  return mounted ? <DemoLessonPlayer {...props} /> : null;
}
