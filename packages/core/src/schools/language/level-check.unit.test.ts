import { levelTestQuestions } from "@zoonk/testing/fixtures/level-tests";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { describe, expect, it } from "vitest";
import {
  type LevelTestBank,
  levelTestAnswerInputSchema,
} from "../../language/level-test/level-test-contract";
import { type LanguagePath } from "../../library/courses/load-language-path";
import { readCheck, showCheck, takeCheckAnswer } from "./level-check";

const bank: LevelTestBank = {
  confirmations: (["reading", "listening"] as const).flatMap((skill) =>
    CEFR_LEVELS.flatMap((level) =>
      [0, 1].map((index) => ({
        answerIndices: [0, 2],
        id: `confirm-${skill}-${level}-${index}`,
        level,
        options: ["right", "b", "right too", "d", "e"],
        passage: "",
        question: "",
        skill,
      })),
    ),
  ),
  questions: levelTestQuestions(CEFR_LEVELS, { count: 12 }),
  speaking: [],
};

const path: LanguagePath = {
  courseId: "course",
  language: "en",
  lessons: (["beginner", "intermediate", "advanced"] as const).map((level) => ({
    chapterId: `first ${level}`,
    chapterTitle: "",
    id: level,
    isHeld: false,
    level,
    minutes: 5,
    picture: null,
    ready: true,
    title: "",
  })),
  stage: "youngTeens",
  targetLanguage: "es",
};

function answerRight(question: { id: string; options: string[] }, multiple: boolean) {
  const source = [...bank.questions, ...(bank.confirmations ?? [])].find(
    ({ id }) => id === question.id,
  );

  const right = new Set(
    source && "answerIndices" in source
      ? source.answerIndices.map((index) => source.options[index])
      : [source?.options[source.answerIndex]],
  );

  const picked = question.options.flatMap((option, index) => (right.has(option) ? [index] : []));
  return multiple ? { answerIndices: picked } : { answerIndex: picked[0] };
}

/** Somebody who gets everything right up to a level, and says "I don't know" above it. */
function takeWhole(known: number): string | null {
  const given = { bank, clips: new Map<string, string>(), pastBasicsId: "first A2", path };
  let progress = readCheck(null, "0190a0a0-0000-7000-8000-000000000001");

  for (let asked = 0; asked <= 12; asked += 1) {
    const step = showCheck({ ...given, progress });

    if (step.kind === "done") {
      return step.chapterId;
    }

    const { id, multiple } = step.question;
    const level = [...bank.questions, ...(bank.confirmations ?? [])].find((one) => one.id === id);
    const knows = level !== undefined && CEFR_LEVELS.indexOf(level.level) <= known;

    progress = takeCheckAnswer(
      { bank, path, progress },
      levelTestAnswerInputSchema.parse({
        questionId: id,
        ...(knows && answerRight(step.question, multiple)),
      }),
    );
  }

  throw new Error("The check never ended");
}

describe("the check that finds where a student starts", () => {
  it("starts a newcomer at the greetings and everybody else past what they know", () => {
    expect(takeWhole(-1)).toBeNull();

    expect(CEFR_LEVELS.map((_, known) => takeWhole(known))).toStrictEqual([
      "first A2",
      "first intermediate",
      "first intermediate",
      "first intermediate",
      "first intermediate",
      "first intermediate",
    ]);
  });
});
