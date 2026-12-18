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

function note(kind: "good" | "improve", text: string) {
  return [{ kind, skill: "judge", text }];
}

const goto = (beat: string) => ({ beat, op: "goto" as const });
const end = (outcome: string) => ({ op: "end" as const, outcome });

export function caseStep(id: string): PlayableTeachingStepOf<"simulation"> {
  return teachingStep("simulation", id, {
    case: {
      beats: [
        {
          id: "start",
          messages: [{ from: "boss", text: "Can we ship?" }],
          moves: [
            {
              id: "ask",
              label: "Ask the AI to check",
              notes: note("good", "You checked first."),
              ops: [{ amount: "max(-30, -risk)", op: "add", quantity: "risk" }, goto("ship-it")],
              quality: "strong",
              replies: [{ from: "ai", text: "It looks safe." }],
            },
            {
              id: "rush",
              label: "Decide now",
              notes: note("improve", "You rushed."),
              ops: [
                { amount: "min(10, 100 - risk)", op: "add", quantity: "risk" },
                goto("ship-it"),
              ],
              quality: "weak",
              replies: [],
            },
          ],
          prompt: "What do you do?",
        },
        {
          id: "ship-it",
          messages: [],
          moves: [
            {
              id: "ship",
              label: "Ship it",
              notes: note("good", "You shipped with evidence."),
              ops: [end("shipped")],
              quality: "strong",
              replies: [],
            },
            {
              id: "stop",
              label: "Stop it",
              notes: note("improve", "You stopped a safe change."),
              ops: [end("stopped")],
              quality: "weak",
              replies: [],
            },
          ],
          prompt: "Now what?",
        },
      ],
      meters: [{ goodWhen: "low", id: "risk", label: "Risk", start: 50 }],
      mission: "Decide whether to ship.",
      outcomes: [
        { id: "shipped", text: "It went out and worked." },
        { id: "stopped", text: "It never went out." },
      ],
      panels: [],
      setting: "Day 1 at a shop",
      skills: [{ id: "judge", name: "Judgment", practice: "Name one risk before you decide." }],
      team: [
        { ai: false, expertise: "Wants to ship", id: "boss", role: "Manager" },
        { ai: true, expertise: "Runs checks", id: "ai", role: "AI assistant" },
      ],
      title: "Should we ship?",
      variant: "work",
    },
    screen: { kind: "case" },
  });
}
