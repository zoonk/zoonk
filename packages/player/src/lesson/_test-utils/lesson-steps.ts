import {
  type PlayableLanguageStep,
  type PlayableSpokenAnswerStep,
  type PlayableTeachingStep,
  type PlayableTeachingStepOf,
  type TeachingStepKind,
} from "@zoonk/core/lesson-player/playable-lesson";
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
    answerText: isCorrect ? "Right" : "Wrong",
    checked: true,
    correctAnswer: isCorrect ? null : "Right",
    corrections: [],
    expected: null,
    feedback: isCorrect ? "Because it is." : "That's the trap.",
    heard: null,
    isCorrect,
    keyPoints: null,
    savedMistake: false,
    score: null,
    spelling: null,
  };
}

export function challengeStep(id: string): PlayableTeachingStepOf<"challenge"> {
  return teachingStep("challenge", id, {
    endings: [
      { id: "shipped", outcome: "It went out and worked." },
      { id: "stopped", outcome: "It never went out." },
    ],
    mission: "Decide whether to ship.",
    nodes: [
      {
        choices: [
          {
            id: "check",
            next: "ship-it",
            note: { text: "You checked first." },
            quality: "strong",
            replies: [{ from: "boss", text: "It looks safe." }],
            text: "Check the numbers first",
            timeJump: {
              label: "A week later",
              panel: { metrics: [{ label: "Errors", value: "0" }] },
            },
          },
          {
            id: "rush",
            next: "ship-it",
            note: { text: "You rushed." },
            quality: "weak",
            replies: [],
            text: "Decide now",
          },
        ],
        id: "start",
        messages: [{ from: "boss", text: "Can we ship?" }],
        prompt: "What do you do?",
      },
      {
        choices: [
          {
            id: "ship",
            next: "shipped",
            note: { text: "You shipped with evidence." },
            quality: "strong",
            replies: [],
            text: "Ship it",
          },
          {
            id: "stop",
            next: "stopped",
            note: { text: "You stopped a safe change." },
            quality: "weak",
            replies: [],
            text: "Stop it",
          },
        ],
        id: "ship-it",
        messages: [],
        prompt: "Now what?",
      },
    ],
    panels: [],
    setting: "Day 1 at a shop",
    startNodeId: "start",
    team: [{ ai: false, expertise: "Wants to ship", id: "boss", role: "Manager" }],
    title: "Should we ship?",
  });
}
