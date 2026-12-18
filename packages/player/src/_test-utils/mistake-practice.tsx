import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import {
  type MistakePracticeFeedback,
  MistakePracticeRun,
} from "@zoonk/learn/mistakes/mistake-practice-run";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { type ComponentProps } from "react";
import { vi } from "vitest";
import { LessonPracticeStep } from "../lesson/lesson-practice-step";
import { render } from "./render";
import { speechClips } from "./speech-clips";

export type Actions = ComponentProps<typeof MistakePracticeRun>["actions"];

type PracticeDrill = ComponentProps<typeof MistakePracticeRun>["practice"][number]["drill"];

const RETRY_DRILL: PracticeDrill = { kind: "retry", lesson: null };

export const ROUND_ID = "practice-round";

const COMPLETION_ID = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4aff";

export const SUMMARY = {
  brainPower: 0,
  ceremony: null,
  certificates: [],
  correct: 0,
  hasMorePractice: false,
  missionMoment: null,
  onboardingMissions: null,
  queue: null,
  reached: { energy: null, level: null },
  seconds: 30,
  story: {
    beats: [
      {
        brainPower: 0,
        correct: 1,
        id: `done:${COMPLETION_ID}`,
        kind: "done" as const,
        mistakesFixed: 1,
        netScore: null,
        stage: null,
        taskKind: "practice" as const,
        total: 1,
      },
    ],
    completionId: COMPLETION_ID,
    version: 1 as const,
  },
  total: 1,
};

function result(checked = true): LessonStepCheckResult {
  return {
    checked,
    correctAnswer: null,
    corrections: [],
    expected: null,
    feedback: "The original answer was checked.",
    isCorrect: checked,
    keyPoints: null,
    savedMistake: false,
    score: null,
    spelling: null,
  };
}

export function practiceFeedback(checked = true): NonNullable<MistakePracticeFeedback> {
  return {
    answerId: checked ? "saved-answer" : null,
    correctAnswer: null,
    explanation: null,
    fixed: checked,
    fixedMistakeIds: checked ? ["original-mistake"] : [],
    isCorrect: checked,
    lessonResult: result(checked),
    mistakeStatus: checked ? "fixed" : "open",
    reached: NOTHING_REACHED,
    requiresLaterDay: false,
    trap: null,
    workedSteps: [],
  };
}

type Practice = ComponentProps<typeof MistakePracticeRun>["practice"];

/** One notebook entry replaying a lesson's step, or asking a bank question. */
export function practiceEntries(
  step: PlayableLibraryStep | null,
  question?: Practice[number]["questions"][number],
  drill: PracticeDrill = RETRY_DRILL,
): Practice {
  return [
    {
      cause: null,
      drill,
      ideasFirst: Boolean(drill.lesson),
      lesson: step
        ? {
            language: "en",
            lessonId: "original-lesson",
            level: "beginner",
            step,
            targetLanguage: "en",
          }
        : null,
      mistakeId: "original-mistake",
      questions: question ? [question] : [],
      showing: "mistake:original-mistake:1",
      snapshot: {
        answer: "The earlier answer",
        question: question?.question ?? "The original lesson question",
      },
      tutorAvailable: true,
    },
  ];
}

export function openPractice(
  step: PlayableLibraryStep | null,
  overrides: Partial<Actions> = {},
  question?: ComponentProps<typeof MistakePracticeRun>["practice"][number]["questions"][number],
  drill: PracticeDrill = RETRY_DRILL,
  {
    dayBlock = false,
    doneHref,
    practice = practiceEntries(step, question, drill),
    progress = [],
  }: {
    dayBlock?: boolean;
    doneHref?: string;
    practice?: Practice;
    progress?: ComponentProps<typeof MistakePracticeRun>["progress"];
  } = {},
) {
  const acknowledgeIdeas = vi.fn<Actions["acknowledgeIdeas"]>().mockResolvedValue(null);
  const again = vi.fn<Actions["again"]>().mockResolvedValue(null);
  const answer = vi.fn<Actions["answer"]>().mockResolvedValue(practiceFeedback());
  const finish = vi.fn<Actions["finish"]>().mockResolvedValue(SUMMARY);
  const actions = { acknowledgeIdeas, again, answer, finish, ...overrides };

  render(
    <LearnProvider
      adapters={{
        analytics: { track: vi.fn() },
        linkComponent: ({
          children,
          href,
          lessonWritten: _lessonWritten,
          onNavigate: _onNavigate,
          prefetch: _prefetch,
          scroll: _scroll,
          ...props
        }) => (
          <a href={href} {...props}>
            {children}
          </a>
        ),
        loadCountries: async () => [],
        routes: {
          buddy: "/buddy",
          journey: "/plan",
          signUp: "/login",
          today: "/today",
          upgrade: "/plus",
        },
      }}
    >
      <DrawnMath content={practice}>
        <SpeechPlayerProvider voice={speechClips().voice}>
          <main className="flex min-h-dvh flex-col">
            <MistakePracticeRun
              actions={actions}
              backHref="/mistakes"
              dayBlock={dayBlock}
              doneHref={doneHref}
              lessonHref={null}
              practice={practice}
              progress={progress}
              roundId={ROUND_ID}
              renderLesson={(props) => <LessonPracticeStep {...props} />}
              trueFalseLabels="trueFalse"
            />
          </main>
        </SpeechPlayerProvider>
      </DrawnMath>
    </LearnProvider>,
  );

  return actions;
}

export type Question = ComponentProps<
  typeof MistakePracticeRun
>["practice"][number]["questions"][number];
type Format = "numeric" | "typed" | "order" | "matchPairs" | "multipleChoice";

export function bankQuestion(format: Format): Question {
  const base = {
    context: "The numbers and context from the original question.",
    image: null,
    itemId: "original-bank-item",
    key: null,
    left: null,
    options: null,
    question: "The original bank question",
    right: null,
    select: null,
    set: null,
    skillId: "original-skill",
    unit: null,
    visual: null,
  };

  if (format === "numeric") {
    return {
      ...base,
      entry: { kind: "integer", locale: "en", places: null },
      format,
      question: "What is 20% of 40?",
    };
  }

  if (format === "multipleChoice") {
    return {
      ...base,
      context: String.raw`Simplify $x^4 y \cdot x^2$ when the bill is $5.`,
      entry: null,
      format,
      options: ["$x^6 y$", "$C_{A0} = 2$ mol/L", "$E_a$ = 50 kJ/mol", "costs $5 or $10"],
      question: "Which one is right?",
      select: 1,
    };
  }

  if (format === "typed") {
    return { ...base, entry: null, format };
  }

  if (format === "order") {
    return { ...base, context: null, entry: null, format, options: ["Wait", "Plant", "Wait"] };
  }

  return {
    ...base,
    context: null,
    entry: null,
    format,
    key: [0, 1],
    left: ["Electron", "Proton"],
    right: ["Negative charge", "Positive charge"],
  };
}
