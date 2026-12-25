import {
  activityContentFixtures,
  engineModeFixtures,
  regionPractice,
} from "@zoonk/testing/fixtures/activity-contents";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { getActivityAnswerRules } from "../library/activities/activity-answers";
import { drawShapes } from "../library/activities/templates/shapes";
import { parseStepContent } from "../library/steps/contract/step-contract";
import { serializeExerciseSteps } from "../player/contracts/prepare-lesson-data";
import { restoreRunAnswers } from "./_utils/restore-run-answers";
import { showStepOptions } from "./_utils/shown-step-options";
import { gradeStepAnswer } from "./grade-step-answer";
import {
  type PlayableActivityStep,
  type PlayableLanguageStep,
  type PlayableTeachingStepOf,
  type TeachingStepKind,
} from "./playable-lesson";

function teachingStep<TKind extends TeachingStepKind>(
  kind: TKind,
  content: unknown,
): PlayableTeachingStepOf<TKind> {
  return {
    citation: null,
    content: parseStepContent(kind, content),
    id: `${kind}-step`,
    image: null,
    imagePending: false,
    kind,
    marks: null,
    position: 0,
    skillId: null,
  };
}

function activityStep(content: unknown): PlayableActivityStep {
  const step = teachingStep("activity", content);
  return { ...step, ...getActivityAnswerRules(step.content) };
}

function exerciseStep(kind: PlayableLanguageStep["kind"], content: object): PlayableLanguageStep {
  const [exercise] = serializeExerciseSteps({
    languages: { language: "en", targetLanguage: "es" },
    resources: { distractorWords: [], lessonSentences: [], lessonWords: [], sentenceWords: [] },
    steps: [{ content, id: `${kind}-step`, kind, position: 0, sentence: null, word: null }],
  });

  if (!exercise) {
    throw new Error("Expected valid exercise content");
  }

  return { exercise, id: exercise.id, kind, position: 0, skillId: null, wordHints: null };
}

describe(gradeStepAnswer, () => {
  const check = teachingStep("check", playableStepContent.check);

  it("accepts every supported height with a free crown and reveals the range only on success", () => {
    const step = activityStep(engineModeFixtures.formulaModel.repotting);

    const shown = showStepOptions({
      lesson: { language: "pt", targetLanguage: null },
      seed: "practice",
      step,
    });

    expect(JSON.stringify(shown)).not.toContain("abs(base");

    if (
      shown.kind !== "activity" ||
      shown.content.template !== "formulaModel" ||
      !shown.content.fields.shapes
    ) {
      throw new Error("The player needs the assembled cutaway");
    }

    const { shapes } = shown.content.fields;

    function grade(base: number, cover?: number) {
      const inputs = [
        { name: "base", value: base },
        ...(cover === undefined ? [] : [{ name: "cover", value: cover }]),
      ];

      return gradeStepAnswer({
        answer: { answer: { inputs, kind: "inputs" }, kind: "activity" },
        language: "pt",
        step,
      });
    }

    expect(grade(4)).toBeNull();
    expect(grade(4, -1)).toBeNull();

    for (const base of [1, 2, 3, 4, 5, 6]) {
      for (const cover of [0, 1, 2]) {
        const isCorrect = cover === 0 && [3, 4, 5].includes(base);
        const result = grade(base, cover);

        expect(result).toMatchObject({
          answerText: null,
          correctAnswer: null,
          expected: null,
          feedback: engineModeFixtures.formulaModel.repotting.check.explanation,
          isCorrect,
        });

        const drawing = drawShapes(shapes, { base, cover });
        const crown = drawing?.find((item) => item.kind === "part" && item.part === "crown");

        expect(crown?.y).toBe(124 - 10 * base);

        expect(result?.readings).toStrictEqual({
          inputs: [
            { name: "base", value: base },
            { name: "cover", value: cover },
          ],
          kind: "setup",
          y: 124 - 10 * base,
          ...(isCorrect ? { maxY: 94, minY: 74 } : {}),
        });
      }
    }
  });

  it("keeps incomplete or unknown regions out of scored attempts and replays the learner's actual pick", () => {
    const step = activityStep(regionPractice);

    const grade = (...ids: string[]) =>
      gradeStepAnswer({
        answer: { answer: { ids, kind: "selection" }, kind: "activity" },
        language: "en",
        step,
      });

    expect(grade()).toBeNull();
    expect(grade("BR-DF")).toBeNull();
    expect(grade("BR", "AR")).toBeNull();

    expect(grade("AR")).toMatchObject({
      isCorrect: false,
      readings: { correct: ["BR"], kind: "mapExplorer", picked: ["AR"] },
    });
  });

  it("grades replies in the target language, including reviewed orders and text without spaces", () => {
    const step = exerciseStep("reply", {
      cue: "Say you travel tomorrow.",
      partner: "Ticket clerk",
      thread: [{ speaker: "them", text: "¿Cuándo viajas?" }],
    });

    const sentence = {
      audioUrl: null,
      distractors: [],
      explanation: "Mañana means tomorrow.",
      id: "sentence",
      ordersPending: false,
      otherSentenceOrders: [["Mañana", "viajo"]],
      otherTranslationOrders: [],
      readsItself: false,
      romanization: null,
      sentence: "Viajo mañana.",
      translation: "I travel tomorrow.",
      translationDistractors: [],
    };

    step.exercise.sentence = sentence;

    const grade = (arrangedWords: string[]) =>
      gradeStepAnswer({ answer: { arrangedWords, kind: "reply" }, language: "en", step });

    expect(grade(["viajo", "mañana"])).toMatchObject({ correctAnswer: null, isCorrect: true });

    expect(grade(["Mañana", "viajo"])).toMatchObject({
      correctAnswer: sentence.sentence,
      isCorrect: true,
    });

    expect(grade(["I", "travel", "tomorrow"])).toMatchObject({
      correctAnswer: sentence.sentence,
      isCorrect: false,
    });

    step.exercise.sentence = { ...sentence, sentence: "明日行きます。" };

    expect(grade(["明日", "行きます"])).toMatchObject({ isCorrect: true });
  });

  it("requires a single real miss and every solved link, and restores the first tries for older players", async () => {
    const pairs = ["aa", "bb", "cc", "dd", "ee"].map((id) => ({
      id,
      left: id,
      right: id.toUpperCase(),
    }));

    const step = activityStep({ ...activityContentFixtures.matchPairs, fields: { pairs } });
    const solution = pairs.map(({ id }) => ({ from: id, to: id }));
    const miss = { from: "aa", to: "bb" };

    const answer = (links: typeof solution) => ({
      answer: { kind: "links" as const, links },
      kind: "activity" as const,
    });

    const corrected = answer([miss, ...solution]);

    expect(gradeStepAnswer({ answer: corrected, language: "en", step })).toMatchObject({
      isCorrect: true,
      score: 0.8,
    });

    for (const links of [
      [miss, miss, ...solution],
      [miss, ...solution.slice(1)],
      [{ from: "aa", to: "x" }, ...solution],
      [miss, ...solution.slice(1), { from: "ee", to: "ee" }],
    ]) {
      expect(gradeStepAnswer({ answer: answer(links), language: "en", step })).toMatchObject({
        isCorrect: false,
      });
    }

    const resumed = await restoreRunAnswers({
      attempts: [
        { answer: corrected, answeredAt: new Date(), isCorrect: true, score: 0.8, stepId: step.id },
      ],
      learner: { userId: "learner" },
      lesson: { language: "en", readingScript: null, steps: [step], targetLanguage: null },
      takes: [],
    });

    expect(resumed).toMatchObject([
      {
        answer: {
          answer: {
            kind: "assignment",
            pairs: { aa: "bb", bb: "bb", cc: "cc", dd: "dd", ee: "ee" },
          },
        },
        result: { isCorrect: true, score: 0.8 },
      },
    ]);
  });

  it("keeps a saved miss when a corrected lesson board would now earn credit", async () => {
    const pairs = ["one", "two", "three", "four", "five"].map((left) => ({
      left,
      right: left.toUpperCase(),
    }));

    const step = exerciseStep("matchColumns", { pairs, question: "Match the words." });
    const answer = { kind: "matchColumns" as const, mistakes: 1, userPairs: pairs };

    expect(gradeStepAnswer({ answer, language: "en", step })).toMatchObject({
      isCorrect: true,
      score: 0.8,
    });

    const saved = await restoreRunAnswers({
      attempts: [
        { answer, answeredAt: new Date(), isCorrect: false, score: null, stepId: step.id },
      ],
      learner: { userId: "learner" },
      lesson: { language: "en", readingScript: null, steps: [step], targetLanguage: null },
      takes: [],
    });

    expect(saved).toMatchObject([
      { answer, result: { feedback: null, isCorrect: false, score: null } },
    ]);
  });

  it("grades a check with the chosen option's reason and the right answer when missed", () => {
    expect(
      gradeStepAnswer({ answer: { kind: "check", optionId: "path" }, language: "en", step: check }),
    ).toStrictEqual({
      answerText: "The electron's exact path",
      correctAnswer: "Where the electron is most likely to be found",
      expected: null,
      feedback: "There is no exact path to show: the electron doesn't follow one.",
      isCorrect: false,
    });

    expect(
      gradeStepAnswer({
        answer: { kind: "check", optionId: "likely" },
        language: "en",
        step: check,
      }),
    ).toMatchObject({ correctAnswer: null, isCorrect: true });
  });

  it("refuses an option the screen doesn't have or an answer of another kind", () => {
    expect(
      gradeStepAnswer({ answer: { kind: "check", optionId: "nope" }, language: "en", step: check }),
    ).toBeNull();

    expect(
      gradeStepAnswer({
        answer: { kind: "typedAnswer", text: "cloud" },
        language: "en",
        step: check,
      }),
    ).toBeNull();
  });

  it("grades a complete set of marks in any order and refuses partial or invented selections", () => {
    const step = activityStep(activityContentFixtures.markText);

    const grade = (ids: string[]) =>
      gradeStepAnswer({
        answer: { answer: { ids, kind: "selection" }, kind: "activity" },
        language: "en",
        step,
      });

    expect(grade(["a"])).toBeNull();
    expect(grade(["a", "a"])).toBeNull();
    expect(grade(["a", "missing"])).toBeNull();
    expect(grade(["a", "c", "d"])).toBeNull();
    expect(grade(["c", "a"])).toMatchObject({ isCorrect: true });

    expect(grade(["b", "c"])).toMatchObject({
      isCorrect: false,
      readings: { found: ["c"], kind: "markText", missed: ["a"], wrong: ["b"] },
    });
  });

  it("gives the lamp states in words on a miss while keeping the numeric solution", () => {
    const states = [
      { label: "Off", value: 0 },
      { label: "On", value: 1 },
    ];

    const step = activityStep({
      check: {
        answer: 1,
        explanation: "Connect the wire.",
        inputs: [{ name: "wire", value: 1 }],
        kind: "numeric",
        output: "lamp",
        question: "Light the lamp",
        tolerance: { kind: "absolute", value: 0 },
      },
      fields: {
        outputs: [{ formula: "wire", id: "lamp", label: "Lamp", states }],
        shapes: {
          alt: "A lamp",
          items: [{ kind: "ellipse", rx: "10+wire", ry: "10", x: "80", y: "80" }],
        },
        variables: [{ initial: 0, label: "Wire", max: 1, min: 0, name: "wire", step: 1 }],
      },
      practice: activityContentFixtures.sheet.practice,
      prompt: "Light the lamp",
      template: "formulaModel",
    });

    expect(
      gradeStepAnswer({
        answer: {
          answer: { inputs: [{ name: "wire", value: 0 }], kind: "inputs" },
          kind: "activity",
        },
        language: "en",
        step,
      }),
    ).toMatchObject({
      answerText: "Off",
      correctAnswer: "On",
      expected: { kind: "numeric", value: 1 },
      isCorrect: false,
    });
  });

  it("grades a numeric activity within its tolerance with the check's explanation", () => {
    const activity = activityStep(playableStepContent.activity);

    const right = gradeStepAnswer({
      answer: { answer: { kind: "numeric", value: 5 }, kind: "activity" },
      language: "en",
      step: activity,
    });

    const wrong = gradeStepAnswer({
      answer: { answer: { kind: "numeric", value: 4 }, kind: "activity" },
      language: "en",
      step: activity,
    });

    expect(right).toMatchObject({ correctAnswer: null, isCorrect: true });

    expect(wrong).toStrictEqual({
      answerText: "4 °C",
      correctAnswer: "5 °C",
      expected: { kind: "numeric", value: 5 },
      feedback: "Start at −3 and go up 8: it takes 3 to reach zero, then 5 more.",
      isCorrect: false,
    });

    expect(
      gradeStepAnswer({
        answer: { answer: { kind: "choice", optionId: "o1" }, kind: "activity" },
        language: "en",
        step: activity,
      }),
    ).toBeNull();
  });

  it.each([
    { answer: 251.54, answerText: "240", correctAnswer: "252", tolerance: 0.05, value: 240 },
    { answer: 251.54, answerText: "252", correctAnswer: null, tolerance: 0.05, value: 251.54 },
    { answer: 0.1667, answerText: "0.2", correctAnswer: "0.17", tolerance: 0.005, value: 0.2 },
    { answer: 251.54, answerText: "251.5", correctAnswer: null, tolerance: 0.05, value: 251.495 },
  ])(
    "writes $value as $answerText at the places the rounding hint names",
    ({ answer, answerText, correctAnswer, tolerance, value }) => {
      const { activity } = playableStepContent;

      const step = activityStep({
        ...activity,
        check: {
          ...activity.check,
          answer,
          tolerance: { kind: "absolute", value: tolerance },
          unit: undefined,
        },
      });

      const graded = gradeStepAnswer({
        answer: { answer: { kind: "numeric", value }, kind: "activity" },
        language: "en",
        step,
      });

      expect(graded).toMatchObject({ answerText, correctAnswer });
    },
  );

  it.each([{ answerText: "0.1254", correctAnswer: "0.13", language: "en", value: 0.1254 }])(
    "keeps a close wrong answer distinct in $language",
    ({ answerText, correctAnswer, language, value }) => {
      const { activity } = playableStepContent;

      const step = activityStep({
        ...activity,
        check: {
          ...activity.check,
          answer: 0.125,
          tolerance: { kind: "absolute", value: 0.0001 },
          unit: undefined,
        },
      });

      const graded = gradeStepAnswer({
        answer: { answer: { kind: "numeric", value }, kind: "activity" },
        language,
        step,
      });

      expect(graded).toMatchObject({ answerText, correctAnswer, isCorrect: false });
    },
  );

  it("grades language exercises with today's check code", () => {
    const multipleChoice = exerciseStep("multipleChoice", playableStepContent.multipleChoice);
    const fillBlank = exerciseStep("fillBlank", playableStepContent.fillBlank);

    expect(
      gradeStepAnswer({
        answer: { kind: "multipleChoice", selectedOptionId: "orbit" },
        language: "en",
        step: multipleChoice,
      }),
    ).toStrictEqual({
      answerText: "An orbit",
      correctAnswer: "A cloud",
      expected: null,
      feedback: "That's the old planet picture.",
      isCorrect: false,
    });

    expect(
      gradeStepAnswer({
        answer: { kind: "fillBlank", userAnswers: ["cloud"] },
        language: "en",
        step: fillBlank,
      }),
    ).toMatchObject({ answerText: "The electron is drawn as a cloud.", isCorrect: true });
  });
});
