import { type Criterion, type TaskCodeChecks } from "@/lib/types";
import { type writeLessonActivities } from "@zoonk/ai/tasks/lesson-writer/lesson-activities";
import { checkWrittenActivities } from "@zoonk/core/library/lessons/_utils/written-activities";
import { publishedLesson } from "../lesson-activity-plan/published-lessons";
import { type LessonActivitiesInput } from "./test-cases";

export const LESSON_ACTIVITIES_CRITERIA: Criterion[] = [
  {
    expectations:
      "Check every answer, output, trace and explanation, and whether the check grades what the learner did. A wrong answer, or an explanation that says something false, teaches the learner the wrong thing and marks them wrong when they're right.",
    id: "accuracy",
    label: "Accuracy",
  },
  {
    expectations:
      "Check that each activity follows its brief and fits the lesson as it stands: its situation, names, numbers and notation, using only what earlier screens taught. Read it one screen at a time, as its template's screens show it: someone tired must find on each screen what its question is about and press the right answer in one read, and it goes on like one short story. In a codeRunner, one step is the lesson's move and each wrong piece's line says what a person would really see. An activity that drifts from the lesson, or asks for something no earlier screen taught, leaves the learner guessing; a screen that gives its answer away teaches nothing.",
    id: "fitsLesson",
    label: "Fits the lesson and the template",
  },
  {
    expectations:
      "Notice learner-facing text that is long, cold or technical, in another language than the lesson's, or code not set as code. Each one makes the screen harder to take in on a phone.",
    id: "style",
    label: "Language and style",
  },
];

type Output = Awaited<ReturnType<typeof writeLessonActivities>>["data"];

export const checkLessonActivities: TaskCodeChecks = async ({ output, testCase }) => {
  const input = testCase.userInput as LessonActivitiesInput;
  const indexes = input.activities.map(({ screen }) => screen - 1);

  const checked = await checkWrittenActivities({
    indexes,
    language: publishedLesson(input.lessonId).language,
    tables: [],
    written: JSON.parse(output) as Output,
  });

  const problems = checked.flatMap(({ index, problems: found }) =>
    found.map((problem) => `Screen ${index + 1}: ${problem}`),
  );

  return {
    passed: checked.filter(({ problems: found }) => found.length === 0).length,
    problems,
    total: checked.length,
  };
};
