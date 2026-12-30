import { isAboveBand } from "@/lib/course-levels";
import { type SituationCheck, checkSituations } from "@/lib/language-course-checks";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { includesAny, usesAny } from "@/lib/words";
import {
  type GoalOpeningParams,
  generateGoalOpening,
} from "@zoonk/ai/tasks/curriculum/goal-opening";
import { type GoalOpeningExpected, TEST_CASES } from "./test-cases";

type GoalOpeningOutput = Awaited<ReturnType<typeof generateGoalOpening>>["data"];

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
    ({ text }) => expected.none && usesAny(text, expected.none),
  );

  return [
    ...(includesAny(skillText, expected.terms)
      ? []
      : [`"${skill.name}" isn't what the goal asks.`]),
    ...generic.map(({ name }) => `"${name}" teaches generic basics.`),
  ];
}

/** A language opens on a whole chapter: its band's first situation, closed by its scene. */
function checkLanguageOpening({
  input,
  opening,
}: {
  input: GoalOpeningParams;
  opening: GoalOpeningOutput;
}): SituationCheck[] {
  if (input.goalKind !== "language") {
    return [];
  }

  const { lessons, title } = opening.chapter;
  const parts = lessons.filter((lesson) => !lesson.reading);

  return [
    ...checkSituations({
      opens: input.courseLevel === "beginner",
      situations: [
        {
          lessonTexts: parts.map((lesson) => lesson.title),
          lessons: parts.length,
          level: input.courseLevel,
          name: title,
          text: title,
        },
      ],
    }),
    {
      criterion: "shape",
      problem: lessons.at(-1)?.scene ? null : `"${title}" doesn't end with its whole scene.`,
    },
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

  const shape = checkLanguageOpening({ input: testCase.userInput as GoalOpeningParams, opening });
  const misshapen = shape.filter(({ problem }) => problem !== null);

  const problems = [
    ...misshapen.map(({ problem }) => problem ?? ""),
    ...(above ? [`"${skill.name}" sits in ${skill.level}, above ${maxLevel}.`] : []),
    ...offGoal,
  ];

  return {
    criteria: [
      ...(above || offGoal.length > 0 ? ["firstSkill"] : []),
      ...(offGoal.length > 0 || misshapen.length > 0 ? ["firstChapter"] : []),
    ],
    passed:
      (above ? 0 : 1) +
      (firstLessons && offGoal.length === 0 ? 1 : 0) +
      shape.length -
      misshapen.length,
    problems,
    total: (firstLessons ? 2 : 1) + shape.length,
  };
};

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
    distribution: "shared",
    first: "latency",
    reads: "A learner starts their first lesson from the opening it picks",
    reason:
      "Every call before the first lesson is one the learner waits on; shared when the goal's general form is",
    waits: "A learner waits in the request",
  },
  testCases: TEST_CASES,
};
