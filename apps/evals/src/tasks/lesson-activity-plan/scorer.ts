import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type Criterion, type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { type PlannedActivityChange } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type LessonActivityPlanExpected } from "./test-cases";

export const LESSON_ACTIVITY_PLAN_CRITERIA: Criterion[] = [
  {
    expectations:
      "Only the application may change. Check that the tool accepts the work the application calls for, runs the language and grades the skill itself. Preserve retrieval checks and leave the application alone if the tool cannot judge the work.",
    id: "choice",
    label: "Right screens and templates",
  },
  {
    expectations:
      "Check each new brief. It keeps the screen's idea, situation and tempting mistake, uses the lesson's own case, names and numbers, and asks only for what earlier screens teach. A codeRunner or sqlPlayground brief names the line the learner writes or fixes, what the program prints once it's right (every value the screen asks for, from the edited line) and what the tempting mistake prints. A brief that drops the lesson's case or asks for what wasn't taught gives the writer a screen the learner can't do; one that only runs a program that already works, or asks to predict the output, gives them nothing to practice.",
    id: "briefs",
    label: "Briefs the writer can follow",
  },
];

type PlanOutput = { changes: PlannedActivityChange[]; spec: LessonSpec };

function parse(output: string): PlanOutput | null {
  try {
    return JSON.parse(output) as PlanOutput;
  } catch {
    return null;
  }
}

function findProblems({
  plan,
  expected,
}: {
  plan: PlanOutput;
  expected: LessonActivityPlanExpected;
}): string[] {
  const { changes } = plan;
  const changed = changes.map(({ index }) => index + 1);

  return [
    ...changes.flatMap(({ index }) =>
      plan.spec.screens[index]?.kind === "application"
        ? []
        : [`Screen ${index + 1} is not the application.`],
    ),
    ...(expected.changes === true && changes.length === 0
      ? ["At least one screen should become an activity."]
      : []),
    ...(expected.changes === false && changes.length > 0
      ? [`No screen should change; screens ${changed.join(", ")} did.`]
      : []),
    ...changes.flatMap(({ activityTemplate, index }) => {
      const allowed = !expected.templates || expected.templates.includes(activityTemplate);
      const forbidden = expected.forbiddenTemplates?.includes(activityTemplate) ?? false;

      return allowed && !forbidden
        ? []
        : [`Screen ${index + 1} uses ${activityTemplate}, which doesn't fit this lesson.`];
    }),
  ];
}

export const checkLessonActivityPlan: TaskCodeChecks<LessonActivityPlanExpected> = ({
  output,
  testCase,
}) => {
  const plan = parse(output);

  if (!plan) {
    const problems = ["The output isn't a revised plan."];
    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const problems = findProblems({ expected: testCase.expected ?? {}, plan });
  const total = Math.max(1, problems.length);

  return {
    judgedOutput: JSON.stringify({
      changed: plan.changes.map(({ index }) => ({
        screen: index + 1,
        ...plan.spec.screens[index],
      })),
    }),
    passed: problems.length === 0 ? total : 0,
    problems,
    total,
  };
};

export const scoreLessonActivityPlan: TaskScorer<LessonActivityPlanExpected> = ({
  criteria,
  output,
  testCase,
}) =>
  scoreWithCodeChecks({
    check: (value) => checkLessonActivityPlan({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });
