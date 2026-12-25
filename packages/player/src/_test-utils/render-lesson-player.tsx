import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import {
  type PlayableLibraryLesson,
  type PlayableTeachingStepOf,
} from "@zoonk/core/lesson-player/playable-lesson";
import { MathMarkupProvider } from "@zoonk/learn/rich-text/math-markup-context";
import { SpeechPlayerProvider, type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type ComponentProps, type ReactNode } from "react";
import { vi } from "vitest";
import { page } from "vitest/browser";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "../lesson/lesson-player-provider";
import { LessonPlayerShell } from "../lesson/lesson-player-shell";
import {
  type LessonPlayerAdapters,
  type LessonRunAnswers,
  type LessonStartOutcome,
} from "../lesson/lesson-player-types";
import { type PlayerLinkComponent } from "../player-context";
import { localAdapters } from "../preview/preview-lesson";
import { PreviewLink } from "../preview/preview-link";
import { render } from "./render";
import { speechClips } from "./speech-clips";

export function runAnswer({
  answer = null,
  answerText = null,
  isCorrect = true,
  minutesAgo = 1,
  stepId,
}: Partial<Pick<LessonRunAnswers[number], "answer" | "isCorrect">> & {
  answerText?: string | null;
  minutesAgo?: number;
  stepId: string;
}): LessonRunAnswers[number] {
  return {
    answer,
    answeredAt: new Date(Date.now() - minutesAgo * MS_PER_MINUTE).toISOString(),
    isCorrect,
    result: {
      answerText,
      checked: true,
      correctAnswer: null,
      corrections: [],
      expected: null,
      feedback: null,
      isCorrect,
      keyPoints: null,
      savedMistake: false,
      score: null,
      spelling: null,
    },
    stepId,
  };
}

type LessonPlace = LessonPlaceInput["place"];

export function lessonPlace(place: Pick<LessonPlace, "draft" | "stepId" | "view">): LessonPlace {
  return { atMap: false, examples: [], guesses: [], missing: [], round: 0, samples: [], ...place };
}

export const LEARNER_ID = "learner";

export function startedRun({
  answers = [],
  clockId = null,
  hyperdrive = { knownStepIds: [], streak: 0 },
  learnerId = LEARNER_ID,
  optionalStepIds,
  replay = false,
  runId = crypto.randomUUID(),
  saved = false,
  startedAt = new Date().toISOString(),
}: Partial<Extract<LessonStartOutcome, { reason: "started" }>> = {}) {
  return {
    answers,
    clockId,
    hyperdrive,
    learnerId,
    optionalStepIds,
    reason: "started" as const,
    replay,
    runId,
    saved,
    startedAt,
  };
}

export function buildAdapters(
  lesson: PlayableLibraryLesson,
  overrides: Partial<LessonPlayerAdapters> = {},
): LessonPlayerAdapters {
  const local = localAdapters(lesson);

  return {
    checkStep: vi.fn(local.checkStep),
    completeLesson: vi.fn(local.completeLesson),
    startLesson: vi.fn(() => Promise.resolve(startedRun())),
    ...overrides,
  };
}

export function completeWithMilestone(
  lesson: PlayableLibraryLesson,
  milestone: { key: string; kind: "belt" | "glasses" },
) {
  const local = localAdapters(lesson);

  return vi.fn<LessonPlayerAdapters["completeLesson"]>(async (input) => {
    const outcome = await local.completeLesson(input);

    return outcome.status === "completed"
      ? {
          ...outcome,
          completion: {
            ...outcome.completion,
            story: {
              beats: [
                {
                  brainPower: 10,
                  correct: 1,
                  id: "done",
                  kind: "done",
                  netScore: null,
                  stage: null,
                  taskKind: "learn",
                  total: 1,
                },
                {
                  id: "milestone",
                  key: milestone.key,
                  kind: "milestone",
                  milestoneId: "story-milestone",
                  milestoneKind: milestone.kind,
                  shownAt: null,
                },
              ],
              completionId: "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4aff",
              version: 1,
            },
          },
        }
      : outcome;
  });
}

export function acceptedAnswerCheck(
  step: PlayableTeachingStepOf<"typedAnswer">,
): LessonPlayerAdapters["checkStep"] {
  return vi.fn<LessonPlayerAdapters["checkStep"]>(({ answer }) => {
    const accepted = step.content.acceptedAnswers ?? [];

    if (answer.kind !== "typedAnswer" || !accepted.includes(answer.text)) {
      return Promise.resolve({ status: "failed" as const });
    }

    return Promise.resolve({
      result: {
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
      },
      status: "checked" as const,
    });
  });
}

type LessonPlayerTestProps = Partial<Omit<LessonPlayerProviderProps, "children" | "lesson">> & {
  children?: ReactNode;
  lesson: PlayableLibraryLesson;
  mathMarkup?: ComponentProps<typeof MathMarkupProvider>["markup"];
  voice?: VoiceText;
};

export function lessonPlayerElement({
  adapters,
  children = <LessonPlayerShell />,
  lesson,
  mathMarkup = {},
  voice = speechClips(),
  ...props
}: LessonPlayerTestProps) {
  return (
    <MathMarkupProvider markup={mathMarkup}>
      <SpeechPlayerProvider voice={voice}>
        <LessonPlayerProvider
          adapters={adapters ?? buildAdapters(lesson)}
          lesson={lesson}
          linkComponent={PreviewLink}
          routes={{
            exit: EXIT_HREF,
            exitTo: null,
            mistakes: "/mistakes",
            nextLesson: null,
            seePlan: (goalId: string) => `/start/${goalId}`,
            signUp: "/login",
            upgrade: "/subscription",
          }}
          viewer={{ learnerId: LEARNER_ID }}
          {...props}
        >
          {children}
        </LessonPlayerProvider>
      </SpeechPlayerProvider>
    </MathMarkupProvider>
  );
}

const EXIT_HREF = "/";

/** Calls `onExit` when the lesson's ✕ link is followed, which is how a learner leaves. */
function exitSpyLink(onExit: () => void): PlayerLinkComponent {
  return function ExitSpyLink(props) {
    return (
      <PreviewLink
        {...props}
        onClick={(event) => {
          props.onClick?.(event);

          if (!event.defaultPrevented && props.href === EXIT_HREF) {
            onExit();
          }
        }}
      />
    );
  };
}

export function renderLessonPlayer(props: LessonPlayerTestProps) {
  const onExit = vi.fn();

  const view = render(lessonPlayerElement({ linkComponent: exitSpyLink(onExit), ...props }), {
    reactStrictMode: true,
  });

  return { ...view, onExit };
}

/** Answers the teaching check right and goes on to the next screen. */
export async function answerRightAndContinue() {
  await page.getByRole("radio", { name: "Where the electron is most likely to be found" }).click();

  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();
}
