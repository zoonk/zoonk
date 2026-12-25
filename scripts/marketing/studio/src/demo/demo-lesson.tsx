"use client";

import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
  type PlayableTeachingStepOf,
} from "@zoonk/core/lesson-player/playable-lesson";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import {
  type LessonRunAnswers,
  type LessonTutorConfig,
} from "@zoonk/player/lesson/lesson-player-types";
import { activityAnswer } from "@zoonk/player/preview/activity-answers";
import { placeAtTurn } from "@zoonk/player/preview/place-at-turn";
import { PreviewAction } from "@zoonk/player/preview/preview-action";
import { rightAnswer } from "@zoonk/player/preview/preview-answers";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { PreviewLink as Link } from "@zoonk/player/preview/preview-link";
import { replyTurn } from "@zoonk/player/preview/preview-replies";
import { activityStep, contentStep } from "@zoonk/player/preview/preview-steps";
import { getExampleTutorConnection } from "@zoonk/player/questions/example-tutor";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useMemo } from "react";
import {
  type DemoLessonStory,
  type DemoQuestion,
  type DemoReadings,
  type DemoStep,
} from "./demo-exam-lesson";
import { HEARD_NOTE, useGuitarInTheRoom } from "./demo-guitar-sound";
import { DEMO_BUDDY } from "./demo-tutor";
import { type DemoLessonTutor } from "./demo-tutor-story";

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

function buildStep(
  step: DemoStep,
  { id, language, position }: { id: string; language: string; position: number },
): PlayableLibraryStep {
  switch (step.kind) {
    case "activity":
      return activityStep({
        content: step.content,
        id,
        language,
        optionPictures: step.optionPictures,
      });
    case "check":
      return toCheck({ id, position, question: step.question });
    case "explanation":
      return contentStep("explanation", { content: step.content, id, image: step.image });
    case "reply":
      return replyTurn({ conversation: step.conversation, id, index: step.turn });
    case "workedExample":
      return contentStep("workedExample", { content: step.content, id });
    default:
      throw new Error("Unknown demo step");
  }
}

function toStep(step: DemoStep, position: number, language: string): PlayableLibraryStep {
  return { ...buildStep(step, { id: demoStepId(position), language, position }), position };
}

/** Where the lesson opens, when that's on one turn of its practice. */
function openingPlace({ steps }: PlayableLibraryLesson, turn: DemoLessonStory["turn"]) {
  const [first] = steps;

  if (!turn || first?.kind !== "activity") {
    return;
  }

  const { solved, ...shown } = turn;
  return placeAtTurn(first, { ...shown, answer: solved ? activityAnswer(first.content) : null });
}

/** What the learner did on a practice that opens on its result. */
function practiceAnswer(readings: DemoReadings): LessonRunAnswers[number]["answer"] {
  switch (readings.kind) {
    case "shortWriting":
      return {
        answer: {
          kind: "assignment",
          pairs: Object.fromEntries(readings.parts.map(({ id, text }) => [id, text])),
        },
        kind: "activity",
      };
    case "sketch":
      return { answer: { kind: "sketch", strokes: readings.strokes }, kind: "activity" };
    case "speak":
      return null;
    default:
      throw new Error("Unknown practice");
  }
}

function savedPractice(step: DemoStep | undefined): LessonRunAnswers | undefined {
  if (step?.kind !== "activity" || !step.readings) {
    return;
  }

  const { readings } = step;

  return [
    {
      answer: practiceAnswer(readings),
      answeredAt: "2026-11-18T18:30:00.000Z",
      isCorrect: false,
      result: {
        answerText: readings.kind === "speak" ? readings.transcript : null,
        checked: false,
        correctAnswer: null,
        corrections: [],
        expected: null,
        feedback: null,
        isCorrect: false,
        keyPoints: null,
        readings,
        savedMistake: false,
        score: null,
        spelling: null,
      },
      stepId: demoStepId(0),
    },
  ];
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
      steps: lesson.steps.map((step, index) => toStep(step, index, language)),
      summary: null,
      targetLanguage: lesson.targetLanguage ?? null,
      title: lesson.title,
    }),
    [language, lesson],
  );

  const resume = useMemo(() => savedPractice(lesson.steps[0]), [lesson.steps]);

  const place = useMemo(() => openingPlace(playable, lesson.turn), [lesson.turn, playable]);

  const adapters = useMemo(() => {
    const local = localAdapters(playable, resume);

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
  }, [finished, playable, resume]);

  const [first] = playable.steps;
  const firstAnswer = answered && first ? rightAnswer(first) : null;

  return (
    <SpeechPlayerProvider voice={null}>
      <LessonPlayerProvider
        adapters={adapters}
        firstAnswer={firstAnswer}
        lesson={playable}
        place={place}
        resume={resume}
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
        <PreviewAction action="check" enabled={answered && firstAnswer !== null} />
        <PreviewAction action="continue" enabled={finished !== null} />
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
  const { playedNotes, presses } = props.lesson;
  useGuitarInTheRoom(playedNotes);

  return (
    <div
      className="contents"
      data-still-enter={presses}
      data-still-until={playedNotes && `:nth-match(${HEARD_NOTE}, ${playedNotes.length})`}
    >
      {mounted && <DemoLessonPlayer {...props} />}
    </div>
  );
}
