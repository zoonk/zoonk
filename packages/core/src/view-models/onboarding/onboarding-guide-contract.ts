import { z } from "zod";

export const GUIDE_STEPS = ["goal", "personalize", "lesson", "plan"] as const;
export const GUIDE_STEP_STATES = ["done", "current", "later", "todo"] as const;
export const GUIDE_LESSON_STATES = ["done", "ready", "stopped", "writing"] as const;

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
          "What the learner picked for the goal's required questions, such as an exam's version: the options' short names, else their names. Empty while unanswered and for a goal with none",
      }),
    lesson: z
      .object({
        preparationMinutes: z
          .int()
          .positive()
          .nullable()
          .meta({
            description:
              "About how many minutes lesson 1 takes to be written, from the measured median for the goal's kind; null once it's written",
          }),
        state: z
          .enum(GUIDE_LESSON_STATES)
          .meta({
            description:
              "`ready` once it can start, `writing` while it's written, `stopped` when writing it failed, `done` once the learner finished it",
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
          "The goal's way to its plan, in order: set the goal (its required questions), personalize (the optional ones), lesson 1, see the plan",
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
  planRevealed: boolean;
  /** Optional questions were answered or skipped and none is left. */
  personalized: boolean;
  requiredLeft: boolean;
};

function readPersonalize({
  personalized,
  questionsLater,
  requiredLeft,
}: GuideFacts): GuideStepState {
  if (requiredLeft) {
    return "todo";
  }

  if (questionsLater) {
    return "later";
  }

  return personalized ? "done" : "current";
}

function readStep({ done, next }: { done: boolean; next: boolean }): GuideStepState {
  if (done) {
    return "done";
  }

  return next ? "current" : "todo";
}

/** Each step's state, from what the goal and its learner did. */
export function toOnboardingGuide({
  personalized,
  planRevealed,
  requiredLeft,
  ...facts
}: GuideFacts): OnboardingGuide {
  const personalize = readPersonalize({ ...facts, personalized, planRevealed, requiredLeft });
  const lessonDone = facts.lesson.state === "done";
  const lessonNext = personalize === "done" || personalize === "later";

  const states: Record<(typeof GUIDE_STEPS)[number], GuideStepState> = {
    goal: requiredLeft ? "current" : "done",
    lesson: readStep({ done: lessonDone, next: lessonNext }),
    personalize,
    plan: readStep({ done: planRevealed, next: lessonDone }),
  };

  return { ...facts, steps: GUIDE_STEPS.map((key) => ({ key, state: states[key] })) };
}
