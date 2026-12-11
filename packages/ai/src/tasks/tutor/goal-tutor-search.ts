import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { collectJsonStrings } from "@zoonk/utils/json";
import { logWarning } from "@zoonk/utils/logger";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { JEV_MODEL_ID } from "../../evaluate/evaluation-models";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type CallScopeContext } from "../lessons/call-scope-context";
import { type TutorScreenContext } from "../lessons/lesson-question-context";
import newGoalInstructions from "./goal-tutor-new-goal.prompt.md";
import instructions from "./goal-tutor-search.prompt.md";

/**
 * On 13 search cases and 15 new-goal cases, each run 3 times (11 Dec 2026), Decider Flash V1.3 was
 * right on every run (39/39 and 45/45) at $0.0077 per 1k, in 0.27 s p50 and 0.45 s p95. Flash V1.2
 * missed a clinical definition asked without naming its society on every run (36/39); Jev was right
 * on all at $0.042 per 1k, and Decider V1.2 too, but over the latency budget (1.31 s p50).
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-flash-v1.3";
const THRESHOLD = 0.5;

/**
 * A decision slower than this leaves the search to the buddy's own judgment, so a slow or failing
 * classifier never holds the answer back.
 */
const DECISION_DEADLINE_MS = 2500;

/** A call is the learner's own, so only the exam it practiced says what it's about. */
function callLines(screen: CallScopeContext): (string | null)[] {
  const mockExam = screen.review?.kind === "speakingMock" ? screen.review.exam : null;
  return [screen.examTask?.exam ?? mockExam];
}

/** Where the screen sits and what it shows, so a message pointing at it reads in its subject. */
function screenLines(screen: TutorScreenContext): (string | null)[] {
  if ("call" in screen) {
    return callLines(screen);
  }

  if ("lessonSteps" in screen) {
    const place = [screen.course.title, screen.chapter.title, screen.lesson.title];
    return [place.filter(Boolean).join(" › "), ...collectJsonStrings(screen.step?.content)];
  }

  if ("lessons" in screen) {
    return [[screen.course?.title, screen.chapter.title].filter(Boolean).join(" › ")];
  }

  if ("subject" in screen) {
    return [screen.subject.name];
  }

  if ("question" in screen) {
    return [screen.skill, screen.question.text];
  }

  return [screen.exam.name];
}

function describeScreen(screen: TutorScreenContext | undefined): string {
  const lines = screen ? screenLines(screen).filter(Boolean) : [];
  return lines.length > 0 ? lines.join("\n") : "none";
}

type FirstStepInput = {
  /** The current plan's areas, so a request about one of them reads as this goal. */
  areas: readonly string[];
  earlierQuestion: string | null;
  goal: string;
  question: string;
  screen: TutorScreenContext | undefined;
};

function toFirstStepInput({ areas, earlierQuestion, goal, question, screen }: FirstStepInput) {
  return {
    AREAS: areas.length > 0 ? areas.join("\n") : "none",
    EARLIER_MESSAGE: earlierQuestion ?? "none",
    GOAL: goal,
    MESSAGE: question,
    SCREEN: describeScreen(screen),
  };
}

export const goalTutorSearchClassifier = {
  question: {
    criteria: {
      false:
        "Stable knowledge (concepts, language, math, science, history, study skills) or a question about the learner's own plan or the app.",
      true: "Answering it right depends on current law, court rulings, official or exam rules, figures or other facts that change.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: THRESHOLD,
  toInput: toFirstStepInput,
};

export const goalTutorNewGoalClassifier = {
  question: {
    criteria: {
      false:
        "A question, advice, a change to this plan, a part of this goal, or a passing mention of something else.",
      true: "The learner asks to start learning, studying or preparing for a subject, skill, language or exam this goal doesn't cover.",
    },
    instructions: newGoalInstructions,
    type: "boolean",
  } as const,
  threshold: THRESHOLD,
  toInput: toFirstStepInput,
};

/** What the buddy's first step does: search first, offer a new goal first, both, or neither. */
export type FirstStep = { newGoal: boolean; search: boolean };

const UNDECIDED: FirstStep = { newGoal: false, search: false };

async function decide({
  analytics,
  ...input
}: FirstStepInput & { analytics?: AiGenerationContext }): Promise<FirstStep> {
  const { answers } = await evaluateQuestions({
    analytics,
    fallbackModel: JEV_MODEL_ID,
    input: toFirstStepInput(input),
    // The question and its screen are saved in the learner's conversation anyway.
    keepInput: true,
    model: EVALUATION_MODEL,
    questions: {
      needsCurrentSource: goalTutorSearchClassifier.question,
      startsNewGoal: goalTutorNewGoalClassifier.question,
    },
    task: "goal-tutor-search",
  });

  return {
    newGoal: decideBoolean({
      probability: answers.startsNewGoal.probability,
      threshold: THRESHOLD,
    }),
    search: decideBoolean({
      probability: answers.needsCurrentSource.probability,
      threshold: THRESHOLD,
    }),
  };
}

function waitForDeadline(): Promise<FirstStep> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(UNDECIDED), DECISION_DEADLINE_MS);
  });
}

/**
 * The model's own judgment skipped searches on law a court had changed (the STF's ADI 1194), and
 * searched the web to write a study plan for another exam instead of offering it as a new goal, so
 * a separate classifier decides both. Neither when it fails or runs late: the buddy still can.
 */
export async function decideFirstStep(
  input: FirstStepInput & { analytics?: AiGenerationContext },
): Promise<FirstStep> {
  const { data, error } = await safeAsync(() => Promise.race([decide(input), waitForDeadline()]));

  if (error) {
    logWarning("[Goal Tutor First Step Error]", error);
    return UNDECIDED;
  }

  return data;
}
