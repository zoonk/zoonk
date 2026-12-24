import { describe, expect, it } from "vitest";
import { serializeExerciseSteps } from "../../player/contracts/prepare-lesson-data";
import { type PlayableLanguageStep } from "../playable-lesson";
import { gradeLessonAnswer } from "./grade-lesson-answer";
import { lessonMistakeSnapshot } from "./lesson-mistake-snapshot";

function fillBlankStep(content: object): PlayableLanguageStep {
  const [exercise] = serializeExerciseSteps({
    languages: { language: "pt", targetLanguage: "en" },
    resources: { distractorWords: [], lessonSentences: [], lessonWords: [], sentenceWords: [] },
    steps: [{ content, id: "blank", kind: "fillBlank", position: 0, sentence: null, word: null }],
  });

  if (!exercise) {
    throw new Error("Expected valid exercise content");
  }

  return {
    exercise,
    id: exercise.id,
    kind: "fillBlank",
    position: 0,
    skillId: null,
    wordHints: null,
  };
}

async function missSnapshot(content: object) {
  const step = fillBlankStep(content);
  const lesson = { id: "lesson", language: "pt", level: "beginner", targetLanguage: "en" } as const;

  const answer = { kind: "fillBlank" as const, userAnswers: ["many"] };

  const verdict = await gradeLessonAnswer({
    answer,
    lesson,
    step,
    useModel: false,
    userId: "user",
  });

  if (!verdict) {
    throw new Error("Expected a verdict");
  }

  return lessonMistakeSnapshot({ answer, answeredKind: "fillBlank", lesson, step, verdict });
}

const blank = {
  answers: ["much"],
  distractors: ["many"],
  feedback: "A deposit is a price, so it's how much.",
  template: "How [BLANK] is the deposit?",
};

describe("a missed fill-in-the-blank in the mistakes notebook", () => {
  it("shows the sentence with a gap and both answers as whole sentences", async () => {
    await expect(missSnapshot(blank)).resolves.toMatchObject({
      answer: "How many is the deposit?",
      correctAnswer: "How much is the deposit?",
      question: "How ______ is the deposit?",
    });
  });

  it("keeps the screen's instruction as the question when it has one", async () => {
    await expect(
      missSnapshot({ ...blank, question: "Complete a pergunta." }),
    ).resolves.toMatchObject({ question: "Complete a pergunta." });
  });
});
