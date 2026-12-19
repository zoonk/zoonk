import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { isAboveBand } from "@/lib/course-levels";
import { type Task, type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import {
  type GoalOpeningParams,
  generateGoalOpening,
} from "@zoonk/ai/tasks/curriculum/goal-opening";
import { normalizeString } from "@zoonk/utils/string";
import { type GoalOpeningExpected, TEST_CASES } from "./test-cases";

type GoalOpeningOutput = Awaited<ReturnType<typeof generateGoalOpening>>["data"];

function includesAny(text: string, terms: readonly string[]): boolean {
  const normalized = normalizeString(text);
  return terms.some((term) => normalized.includes(normalizeString(term)));
}

/** The first skill is what the goal asks, and neither it nor its first three lessons teach generic basics. */
function findOffGoalLessons({
  expected,
  opening,
}: {
  expected: NonNullable<GoalOpeningExpected["firstLessons"]>;
  opening: GoalOpeningOutput;
}): string[] {
  const { skill } = opening;
  const skillText = `${skill.name} ${skill.description}`;

  const lessons = opening.chapter.lessons
    .slice(0, 3)
    .map(({ description, title }) => ({ name: title, text: `${title} ${description}` }));

  const generic = [{ name: skill.name, text: skillText }, ...lessons].filter(
    ({ text }) => expected.none && includesAny(text, expected.none),
  );

  return [
    ...(includesAny(skillText, expected.terms)
      ? []
      : [`"${skill.name}" isn't what the goal asks.`]),
    ...generic.map(({ name }) => `"${name}" teaches generic basics.`),
  ];
}

/**
 * Every learner of the course meets the first skill in its band, whatever this learner's level, and
 * a focused goal opens on its own work.
 */
const checkOpening: TaskCodeChecks<GoalOpeningExpected> = ({ output, testCase }) => {
  const { firstLessons, maxLevel } = testCase.expected ?? {};
  const opening = JSON.parse(output) as GoalOpeningOutput;
  const { skill } = opening;
  const above = maxLevel !== undefined && isAboveBand({ level: skill.level, max: maxLevel });
  const offGoal = firstLessons ? findOffGoalLessons({ expected: firstLessons, opening }) : [];

  const problems = [
    ...(above ? [`"${skill.name}" sits in ${skill.level}, above ${maxLevel}.`] : []),
    ...offGoal,
  ];

  return {
    criteria: [
      ...(above || offGoal.length > 0 ? ["firstSkill"] : []),
      ...(offGoal.length > 0 ? ["firstChapter"] : []),
    ],
    judgedOutput: output,
    passed: (above ? 0 : 1) + (firstLessons && offGoal.length === 0 ? 1 : 0),
    problems,
    total: firstLessons ? 2 : 1,
  };
};

const scoreOpening: TaskScorer<GoalOpeningExpected> = ({ criteria, output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkOpening({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });

export const goalOpeningTask: Task<GoalOpeningParams, GoalOpeningOutput, GoalOpeningExpected> = {
  codeChecks: checkOpening,
  criteria: [
    {
      expectations:
        "The skill is where this learner's path starts: it builds on nothing the path teaches, starts at the goal's own subject, and fits their level and purpose. Notice an introduction, an overview of the field, its history or why it matters standing in for a real first skill, or a skill pitched too high or too low. Cost: the first lesson teaches nothing the learner came for, or loses them.",
      id: "firstSkill",
      label: "The first skill",
    },
    {
      expectations:
        "The course is the shared catalog subject that teaches the skill, with the title a catalog would use. Notice a title about this one learner, or a course that doesn't teach the skill. Cost: the lesson lands in the wrong course, and other learners can't find or reuse it.",
      id: "course",
      label: "The course",
    },
    {
      expectations:
        "The chapter teaches that skill at its level, its first lesson starts on a concrete idea of the subject, every lesson is one idea of 2 to 5 minutes, and no two lessons teach the same thing. Titles are the searchable names of their topics. Notice a vague first lesson, a lesson that packs several ideas, or two lessons that overlap. Cost: the learner's first minutes are slow, repeated or confusing.",
      id: "firstChapter",
      label: "The first chapter",
    },
  ],
  description:
    "Pick a learn goal's first skill, the course that teaches it and that skill's first chapter, so the first lesson is written before the plan",
  generate: generateGoalOpening,
  id: "goal-opening",
  name: "Goal opening",
  priorities: {
    comparison: {
      criteria: { course: "counts", firstChapter: "counts", firstSkill: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.shared,
    },
    distribution: "shared",
    first: "latency",
    reads: "A learner starts their first lesson from the opening it picks",
    reason:
      "Every call before the first lesson is one the learner waits on; shared when the goal's general form is",
    waits: "A learner waits in the request",
  },
  score: scoreOpening,
  testCases: TEST_CASES,
};
