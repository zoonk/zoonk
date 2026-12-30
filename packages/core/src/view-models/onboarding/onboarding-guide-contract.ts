import { z } from "zod";
import { studyNextHoldSchema } from "../../sessions/next-hold-contract";

const GUIDE_STEPS = ["goal", "personalize", "lesson", "plan"] as const;
const GUIDE_STEP_STATES = ["done", "current", "later", "todo"] as const;
const GUIDE_LESSON_STATES = ["done", "ready", "stopped", "writing"] as const;

const countSchema = z.int().nonnegative();

export const onboardingGuideSchema = z
  .object({
    aboutYouQuestions: countSchema.meta({
      description:
        "About-you questions left for the learner in the goal's language, asked after the plan's questions; 0 for a language goal",
    }),
    firstGoal: z
      .boolean()
      .meta({
        description:
          "The learner's first study goal, which their buddy and the first onboarding mission go with; false for every later goal",
      }),
    goalAnswers: z
      .array(z.string())
      .meta({
        description:
          "What the learner picked for the goal's required questions, such as an exam's country and version: an option's short name, else its name. Empty while unanswered and for a goal with none",
      }),
    lesson: z
      .object({
        hold: studyNextHoldSchema.meta({
          description:
            "The cap holding lesson 1 before the learner starts it, known before the lesson is. For a guest it also covers a lesson nobody has written that they can't have written: their one new lesson is used (`limit` 1), or the day's AI budget for guests is spent (`period` `day`). Null once it's theirs to start and once the plan was shown",
        }),
        preparationMinutes: z
          .int()
          .positive()
          .nullable()
          .meta({
            description:
              "About how many minutes lesson 1 takes to be written, from the measured median for the goal's kind; null once it's written and while `hold` holds it",
          }),
        state: z
          .enum(GUIDE_LESSON_STATES)
          .meta({
            description:
              "`ready` once it's written, `writing` while it's written, `stopped` when writing it failed or nobody is writing it, `done` once the learner finished it",
          }),
        title: z
          .string()
          .nullable()
          .meta({ description: "Lesson 1's title; null until the lesson is known" }),
      })
      .meta({ description: "The goal's first lesson" }),
    planQuestions: countSchema.meta({
      description:
        "Optional questions left that shape the plan, the level test not included; required ones aren't counted",
    }),
    questionsLater: z
      .boolean()
      .meta({
        description:
          "The learner chose lesson 1 before the questions that shape the plan and hasn't answered one since",
      }),
    steps: z
      .array(
        z.object({
          key: z.enum(GUIDE_STEPS),
          state: z
            .enum(GUIDE_STEP_STATES)
            .meta({
              description:
                "`done`; `current`, the one to do now; `later`, put off by the learner; `todo`, after the current one",
            }),
        }),
      )
      .meta({
        description:
          "The goal's way to its plan, in order: set the goal (its required questions), personalize (the optional ones and a language's level test), lesson 1, see the plan. `personalize` is left out of a goal with nothing to ask, whose own words already said it",
      }),
    testMinutes: z
      .int()
      .positive()
      .nullable()
      .meta({
        description:
          "How long a language goal's level test takes, when it's offered with the questions",
      }),
  })
  .meta({ id: "OnboardingGuide" });

export type OnboardingGuide = z.infer<typeof onboardingGuideSchema>;

type GuideStepState = (typeof GUIDE_STEP_STATES)[number];

type GuideFacts = Omit<OnboardingGuide, "steps"> & {
  /** The learner answered or skipped an optional question of this goal's. */
  answered: boolean;
  planRevealed: boolean;
  requiredLeft: boolean;
};

/** Null when nothing optional was ever asked, so no step says their answers shaped the plan. */
function readPersonalize({
  aboutYouQuestions,
  answered,
  planQuestions,
  questionsLater,
  requiredLeft,
  testMinutes,
}: GuideFacts): GuideStepState | null {
  if (planQuestions + aboutYouQuestions === 0 && testMinutes === null) {
    return answered ? "done" : null;
  }

  if (requiredLeft) {
    return "todo";
  }

  return questionsLater ? "later" : "current";
}

function readStep({ done, next }: { done: boolean; next: boolean }): GuideStepState {
  if (done) {
    return "done";
  }

  return next ? "current" : "todo";
}

/** Each step's state, from what the goal and its learner did. */
export function toOnboardingGuide(given: GuideFacts): OnboardingGuide {
  const { answered: _answered, planRevealed, requiredLeft, ...facts } = given;
  const personalize = readPersonalize(given);
  const lessonDone = facts.lesson.state === "done";
  const lessonNext = !requiredLeft && personalize !== "current";

  const states: Record<(typeof GUIDE_STEPS)[number], GuideStepState | null> = {
    goal: requiredLeft ? "current" : "done",
    lesson: readStep({ done: lessonDone, next: lessonNext }),
    personalize,
    plan: readStep({ done: planRevealed, next: lessonDone }),
  };

  return {
    ...facts,
    steps: GUIDE_STEPS.flatMap((key) => {
      const state = states[key];
      return state ? [{ key, state }] : [];
    }),
  };
}
