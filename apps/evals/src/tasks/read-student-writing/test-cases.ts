import { type TestCase } from "@/lib/types";
import { type StudentWritingParams } from "@zoonk/ai/tasks/schools/read-student-writing";
import { type WritingKind, listRubricPoints } from "@zoonk/core/schools/writing/rubrics";
import ellipse from "../grade-essay/cases/ellipse-answers.json";
import { STUDENT_TEXTS } from "./student-texts";
import { type StudentWritingExpected } from "./task";

type Case = TestCase<StudentWritingExpected, StudentWritingParams>;

const RATED_AGE = 15;
const RATED_CASES = 24;
/** The corpus marks from 1 to 5, and a point goes from 1 to 4. */
const LOWEST = 1;
const HIGHEST_RATED = 5;
const HIGHEST_LEVEL = 4;

function toRubric({ age, kind, language }: { age: number; kind: WritingKind; language: string }) {
  return listRubricPoints({ age, kind }).map(({ criterion, description }, index) => ({
    criterion: criterion[language] ?? "",
    description: description[language] ?? "",
    id: `point-${index + 1}`,
  }));
}

const written = STUDENT_TEXTS.map(({ age, id, kind, language, levels, task, text }): Case => ({
  expected: { levels: levels ?? null },
  id,
  language,
  userInput: { age, language, rubric: toRubric({ age, kind, language }), task, text },
}));

function toLevel(rated: number): number {
  return LOWEST + ((rated - LOWEST) * (HIGHEST_LEVEL - LOWEST)) / (HIGHEST_RATED - LOWEST);
}

/**
 * Essays by students in US schools, each marked by trained raters on several scales. Two of theirs are two of
 * our points: how a text is put together, and its spelling and punctuation. Taken evenly from the lowest
 * marked to the highest. Source and license: `eval-results/written-calibration/README.md`.
 */
const rated = ellipse
  .toSorted((a, b) => (a.scores[0] ?? 0) - (b.scores[0] ?? 0) || a.id.localeCompare(b.id))
  .filter((_, index, all) => index % (all.length / RATED_CASES) < 1)
  .map(({ id, prompt, scores, text }): Case => ({
    expected: { levels: [null, null, toLevel(scores[0] ?? 0), toLevel(scores.at(-1) ?? 0)] },
    id: `en-rated-${id}`,
    language: "en",
    userInput: {
      age: RATED_AGE,
      language: "en",
      rubric: toRubric({ age: RATED_AGE, kind: "opinion", language: "en" }),
      task: `Write an essay on this topic: ${prompt}.`,
      text,
    },
  }));

export const TEST_CASES: Case[] = [...written, ...rated];
