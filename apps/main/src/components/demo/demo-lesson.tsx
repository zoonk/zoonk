"use client";

import { Link } from "@/i18n/navigation";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
  type PlayableTeachingStepOf,
} from "@zoonk/core/lesson-player/playable-lesson";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { SpeechPlayerProvider, type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { useLessonPlayer } from "@zoonk/player/lesson/lesson-player-context";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { rightAnswer } from "@zoonk/player/preview/preview-answers";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { replyTurn } from "@zoonk/player/preview/preview-replies";
import { activityStep, contentStep } from "@zoonk/player/preview/preview-steps";
import { getExampleTutorConnection } from "@zoonk/player/questions/example-tutor";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { type DemoLessonStory, type DemoQuestion, type DemoStep } from "./demo-exam-lesson";
import { DEMO_BUDDY } from "./demo-tutor";
import { type DemoLessonTutor } from "./demo-tutor-story";

const noVoice: VoiceText = () => Promise.resolve({ limit: null, status: "failed" });

/** Ids shaped as a learner's lesson has them, which the buddy's questions name. */
const DEMO_LESSON_ID = "00000000-0000-4000-8000-0000000000e0";

function demoStepId(position: number) {
  return `00000000-0000-4000-9000-${String(position).padStart(12, "0")}`;
}

function toCheck({
  id,
  position,
  question,
}: {
  id: string;
  position: number;
  question: DemoQuestion;
}): PlayableTeachingStepOf<"check"> {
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
    id,
    image: null,
    imagePending: false,
    kind: "check",
    marks: null,
    position,
    skillId: null,
  };
}

function buildStep(step: DemoStep, id: string, position: number): PlayableLibraryStep {
  switch (step.kind) {
    case "activity":
      return activityStep({ content: step.content, id });
    case "check":
      return toCheck({ id, position, question: step.question });
    case "explanation":
      return contentStep("explanation", { content: step.content, id });
    case "reply":
      return replyTurn({ conversation: step.conversation, id, index: step.turn });
    case "workedExample":
      return contentStep("workedExample", { content: step.content, id });
    default:
      throw new Error("Unknown demo step");
  }
}

function toStep(step: DemoStep, position: number): PlayableLibraryStep {
  return { ...buildStep(step, demoStepId(position), position), position };
}

type DemoLessonProps = {
  answered: boolean;
  /** Opens on the lesson's end with this story: its one screen is read, so the lesson finishes. */
  finished: CompletionStory | null;
  back: string;
  language: string;
  lesson: DemoLessonStory;
  tutor: DemoLessonTutor;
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

/** With `finished`, the lesson moves past its one screen as it opens, so it shows its end. */
function FinishLesson({ enabled }: { enabled: boolean }) {
  const { actions } = useLessonPlayer();
  const finished = useRef(false);
  const finish = useEffectEvent(actions.continue);

  useEffect(() => {
    if (enabled && !finished.current) {
      finished.current = true;
      finish();
    }
  }, [enabled]);

  return null;
}

/** The buddy beside the lesson, as a learner has it, answering its suggestions from the story. */
function useDemoTutor({ answers, suggestions }: DemoLessonTutor): LessonTutorConfig {
  return useMemo(
    () => ({
      buddy: DEMO_BUDDY,
      canAsk: true,
      connection: getExampleTutorConnection(answers),
      navigation: { linkComponent: Link, loginHref: "/start", subscriptionHref: "/pricing" },
      suggestions,
      suggestionsOnly: true,
    }),
    [answers, suggestions],
  );
}

function DemoLessonPlayer({ answered, back, finished, language, lesson, tutor }: DemoLessonProps) {
  const lessonTutor = useDemoTutor(tutor);

  const playable = useMemo(
    (): PlayableLibraryLesson => ({
      canDo: null,
      chapter: null,
      description: lesson.title,
      id: DEMO_LESSON_ID,
      language,
      level: "beginner",
      skills: [],
      steps: lesson.steps.map((step, index) => toStep(step, index)),
      summary: null,
      targetLanguage: lesson.targetLanguage ?? null,
      title: lesson.title,
    }),
    [language, lesson],
  );

  const adapters = useMemo(() => {
    const local = localAdapters(playable);

    if (!finished) {
      return local;
    }

    return {
      ...local,
      completeLesson: async (input: Parameters<typeof local.completeLesson>[0]) => {
        const outcome = await local.completeLesson(input);

        return outcome.status === "completed"
          ? { ...outcome, completion: { ...outcome.completion, story: finished } }
          : outcome;
      },
    };
  }, [finished, playable]);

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
        tutor={lessonTutor}
        viewer={{ learnerId: PREVIEW_LEARNER_ID }}
      >
        <CheckFirstAnswer enabled={firstAnswer !== null} />
        <FinishLesson enabled={finished !== null} />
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

  return (
    <div className="contents" data-still-enter={props.lesson.presses}>
      {mounted && <DemoLessonPlayer {...props} />}
    </div>
  );
}
