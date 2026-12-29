import { type ExerciseKind } from "@zoonk/core/player/contracts/exercise-content";
import { type PreviewEntry, entry } from "./preview-entry";
import { languageStep, spokenFromMemoryStep } from "./preview-steps";

const LANGUAGE_KINDS: readonly ExerciseKind[] = [
  "vocabulary",
  "translation",
  "reading",
  "listening",
  "fillBlank",
  "matchColumns",
  "multipleChoice",
  "alphabet",
];

/**
 * A word or a letter is read aloud as its screen opens, so its preview has the sound's controls.
 */
const READ_ALOUD_KINDS = new Set<ExerciseKind>(["alphabet", "vocabulary"]);

function toChoices(options: { romanization?: string; text: string }[]) {
  return options.map((option, index) => ({
    ...option,
    feedback: "",
    id: String(index),
    isCorrect: index === 0,
  }));
}

/**
 * What a choice asks about: a text with its question, a word alone, and a moment to say something
 * in.
 */
const LANGUAGE_CHOICES = {
  moment: {
    options: toChoices([
      { romanization: "ohayō gozaimasu", text: "おはようございます" },
      { romanization: "konbanwa", text: "こんばんは" },
      { romanization: "sayōnara", text: "さようなら" },
    ]),
    question: "It's eight in the morning and you walk into the office. What do you say?",
  },
  text: {
    context:
      "The flat looked perfect in the photos. When I got there, though, the kitchen turned out to be a cupboard with a sink. The agent kept saying it had character. I told her I'd think it over, and took the bus straight to the next one.",
    options: toChoices([
      { text: "They aren't going to take it." },
      { text: "They want to see the kitchen again." },
      { text: "They're asking for a lower rent." },
    ]),
    question: "What did they decide about the flat?",
  },
  word: {
    context: "ありがとう",
    options: toChoices([
      { romanization: "arigatō", text: "thank you" },
      { romanization: "konnichiwa", text: "hello" },
      { romanization: "sayōnara", text: "goodbye" },
    ]),
  },
};

export const languageEntries: readonly PreviewEntry[] = [
  ...LANGUAGE_KINDS.map((kind) =>
    entry({
      group: "Language",
      id: `language-${kind}`,
      label: kind,
      screen: (id) => languageStep(kind, undefined, { id, sound: READ_ALOUD_KINDS.has(kind) }),
    }),
  ),
  ...Object.entries(LANGUAGE_CHOICES).map(([name, content]) =>
    entry({
      group: "Language",
      id: `language-choice-${name}`,
      label: `Choice about a ${name}`,
      screen: (id) => languageStep("multipleChoice", content, { id, sound: name === "text" }),
    }),
  ),
  entry({
    group: "Language",
    id: "language-listening-sound",
    label: "listening: by ear",
    screen: (id) => languageStep("listening", undefined, { id, sound: true }),
  }),
  entry({
    group: "Language",
    id: "language-from-memory",
    label: "Say a sentence from memory",
    screen: (id) => spokenFromMemoryStep({ id }),
  }),
];
