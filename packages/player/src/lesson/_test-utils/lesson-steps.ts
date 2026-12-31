import {
  type PlayableLanguageStep,
  type PlayableSpokenAnswerStep,
  type PlayableTeachingStep,
  type PlayableTeachingStepOf,
  type TeachingStepKind,
} from "@zoonk/core/lesson-player/playable-lesson";
import { BLANK_RESULT } from "../_utils/lesson-results";
import { type LessonPlayerAction } from "../lesson-player-state";
import { type LessonStepResult } from "../lesson-player-types";

function teachingStep<TKind extends TeachingStepKind>(
  kind: TKind,
  id: string,
  content: PlayableTeachingStepOf<TKind>["content"],
): PlayableTeachingStepOf<TKind> {
  return {
    citation: null,
    content,
    id,
    image: null,
    imagePending: false,
    kind,
    marks: null,
    position: 0,
    skillId: null,
  };
}

export function explanationStep(id: string): PlayableTeachingStep {
  return teachingStep("explanation", id, { text: `Idea ${id}`, title: `Title ${id}` });
}

export function workedExampleStep(id: string): PlayableTeachingStep {
  return teachingStep("workedExample", id, {
    problem: "What is 25% of 80?",
    result: "20",
    steps: [
      { text: "Split 80 into four parts" },
      { text: "Each part is 20" },
      { text: "So 25% is 20" },
    ],
  });
}

export function checkStep(id: string): PlayableTeachingStep {
  return teachingStep("check", id, {
    basis: null,
    options: [
      { id: "right", isCorrect: true, reason: "Because it is.", text: "Right" },
      { id: "wrong", isCorrect: false, reason: "That's the trap.", text: "Wrong" },
    ],
    question: `Question ${id}?`,
  });
}

export function hookGuessStep(id: string): PlayableTeachingStep {
  return teachingStep("hook", id, {
    options: [
      { id: "yes", isCorrect: false, text: "Yes" },
      { id: "no", isCorrect: true, text: "No" },
    ],
    question: "Guess?",
    reveal: "No, and here's why.",
    variant: "guess",
  });
}

export function typedAnswerStep(id: string): PlayableTeachingStep {
  return teachingStep("typedAnswer", id, {
    basis: null,
    keyPoints: ["Names the cloud"],
    question: "Why a cloud?",
    sampleAnswer: "Because it maps chances.",
  });
}

export function spokenAnswerStep(id: string): PlayableSpokenAnswerStep {
  return {
    ...teachingStep("spokenAnswer", id, {
      language: "en",
      prompt: "Say it out loud",
      targetText: "The electron is a cloud",
    }),
    listening: null,
  };
}

/** A sentence to say aloud, or to hear and build when the learner can't talk. */
export function heardInsteadStep(id: string): PlayableSpokenAnswerStep {
  return {
    ...spokenAnswerStep(id),
    listening: {
      ...fillBlankStep(id).exercise,
      content: {},
      kind: "listening",
      sentence: {
        audioUrl: "https://example.com/cloud.mp3",
        distractors: [],
        explanation: null,
        id,
        ordersPending: false,
        otherSentenceOrders: [],
        otherTranslationOrders: [],
        readsItself: true,
        romanization: null,
        sentence: "The electron is a cloud",
        translation: "The electron is a cloud",
        translationDistractors: [],
      },
    },
  };
}

/** The same sentence, built from tiles. */
export function builtStep(id: string): PlayableLanguageStep {
  const { listening, position, skillId } = heardInsteadStep(id);

  return {
    exercise: { ...fillBlankStep(id).exercise, ...listening, kind: "reading" },
    id,
    kind: "reading",
    position,
    skillId,
    wordHints: null,
  };
}

export function numberAnswerStep(id: string): PlayableTeachingStep {
  return teachingStep("typedAnswer", id, {
    acceptedAnswers: ["20"],
    basis: null,
    keyPoints: ["Finds 20"],
    question: "What is 25% of 80?",
    sampleAnswer: "20",
  });
}

export function fillBlankStep(id: string): PlayableLanguageStep {
  return {
    exercise: {
      content: {
        answers: ["pay"],
        distractors: ["rent"],
        feedback: "You pay rent.",
        question: "Fill in the blank",
        template: "I [BLANK] rent.",
      },
      fillBlankOptions: [],
      id,
      kind: "fillBlank",
      matchColumnsRightItems: [],
      position: 0,
      readingPromptWords: [],
      sentence: null,
      sentenceWordOptions: [],
      translationOptions: [],
      vocabularyOptions: [],
      word: null,
      wordBankOptions: [],
    },
    id,
    kind: "fillBlank",
    position: 0,
    skillId: null,
    wordHints: null,
  };
}

export function summaryStep(id: string): PlayableTeachingStep {
  return teachingStep("summary", id, { ideas: [{ text: "One idea." }] });
}

export function stepResult(isCorrect: boolean): LessonStepResult {
  return {
    ...BLANK_RESULT,
    answerText: isCorrect ? "Right" : "Wrong",
    checked: true,
    correctAnswer: isCorrect ? null : "Right",
    feedback: isCorrect ? "Because it is." : "That's the trap.",
    isCorrect,
  };
}

export function answerCheck(stepId: string, isCorrect: boolean): LessonPlayerAction[] {
  return [
    {
      answer: { kind: "check", optionId: isCorrect ? "right" : "wrong" },
      stepId,
      type: "selectAnswer",
    },
    { counts: true, result: stepResult(isCorrect), stepId, type: "checkResolved" },
  ];
}
