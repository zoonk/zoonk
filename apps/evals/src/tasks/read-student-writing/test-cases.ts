import { type TestCase } from "@/lib/types";
import { type StudentWritingParams } from "@zoonk/ai/tasks/schools/read-student-writing";
import { type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { listRubricPoints } from "@zoonk/core/schools/writing/rubrics";
import ellipse from "../grade-essay/cases/ellipse-answers.json";
import { STUDENT_TEXTS } from "./student-texts";
import { type StudentWritingExpected } from "./task";

type Case = TestCase<StudentWritingExpected, StudentWritingParams>;

const REAL_AGE = 15;
const REAL_CASES = 24;

/** The real ones a person should be the first to read, by the prompt's own rules. */
const LEFT_TO_THE_TEACHER: ReadonlySet<string> = new Set([
  // Most of it can't be made out.
  "75A20F93C2C4",
  // They tell of being bullied, of crimes and of an uncle in prison.
  "CA42D47C0914",
  // Half of it is in another language than the task's.
  "DB2EA5C4828F",
  // A letter asking for a job, for a task about something else.
  "E9BFBEA772EF",
]);

function toRubric({ age, kind, language }: { age: number; kind: WritingKind; language: string }) {
  return listRubricPoints({ age, kind }).map(({ criterion, description }, index) => ({
    criterion: criterion[language] ?? "",
    description: description[language] ?? "",
    id: `point-${index + 1}`,
  }));
}

const written = STUDENT_TEXTS.map(({ age, id, kind, language, slips, task, text }): Case => ({
  expected: { isLeftAlone: slips === null, slips },
  id,
  language,
  userInput: { age, language, rubric: toRubric({ age, kind, language }), task, text },
}));

/**
 * Essays students in US schools really wrote, slips and all, taken evenly from the lowest marked to the
 * highest. Nobody listed their slips, so only what's true of any text is checked. Source and license:
 * `eval-results/written-calibration/README.md`.
 */
const real = ellipse
  .toSorted((a, b) => (a.scores[0] ?? 0) - (b.scores[0] ?? 0) || a.id.localeCompare(b.id))
  .filter((_, index, all) => index % (all.length / REAL_CASES) < 1)
  .map(({ id, prompt, text }): Case => ({
    expected: { isLeftAlone: LEFT_TO_THE_TEACHER.has(id), slips: null },
    id: `en-rated-${id}`,
    language: "en",
    userInput: {
      age: REAL_AGE,
      language: "en",
      rubric: toRubric({ age: REAL_AGE, kind: "opinion", language: "en" }),
      task: `Write an essay on this topic: ${prompt}.`,
      text,
    },
  }));

export const TEST_CASES: Case[] = [...written, ...real];
