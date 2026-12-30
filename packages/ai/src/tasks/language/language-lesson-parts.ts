import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: words come before the sentences that use them, the tip before its practice and pattern, and the description after everything it describes. */

/**
 * Where code picks the wrong options, the writer only names the shown ones that would be right too.
 */
export const alsoRight = z.array(z.string());

export const wordSchema = z.object({
  word: z.string(),
  translation: z.string(),
  use: z.string().optional(),
  /** Null from B1 up, but for a word whose spelling misleads someone who reads the language. */
  pronunciation: z.string().nullable(),
  readingIpa: z.string().nullable().optional(),
  romanization: z.string().nullable(),
  tip: z.string().nullable(),
  note: z.string().nullable(),
  distractors: z.array(z.string()),
  alsoRight: alsoRight.optional(),
});

export const sentenceSchema = z.object({
  sentence: z.string(),
  translation: z.string(),
  explanation: z.string(),
  romanization: z.string().nullable(),
  distractors: z.array(z.string()),
  translationDistractors: z.array(z.string()),
  alsoRight: alsoRight.optional(),
  speakingPrompt: z.string().nullable(),
});

/** A tip step is one line on a phone, over the sentence that shows it. */
const TIP_STEP_TARGET = 40;

export const tipStepSchema = z.object({
  text: aimForCharacters(z.string(), TIP_STEP_TARGET),
  sentence: z.string(),
  translation: z.string(),
  romanization: z.string().nullable(),
  marks: z.array(z.string()),
  mistake: z.string().nullable(),
});

export const practiceSchema = z.object({
  question: z.string().nullable(),
  template: z.string(),
  answer: z.string(),
  romanization: z.string().nullable().optional(),
  distractors: z.array(z.string()),
  alsoRight: alsoRight.optional(),
  feedback: z.string(),
});

/** A moment described in the learner's language: they choose which shown phrase to say in it. */
export const momentSchema = z.object({
  moment: z.string(),
  answer: z.string(),
  distractors: z.array(z.string()),
  alsoRight: alsoRight.optional(),
  feedback: z.string(),
});

/** The connected text an independent or proficient lesson reads, with one question on it. */
export const passageSchema = z.object({
  text: z.string(),
  translation: z.string(),
  question: z.string(),
  answer: z.string(),
  distractors: z.array(z.string()).min(2),
  feedback: z.string(),
});

const MIN_EXCHANGE_LINES = 4;
const MAX_EXCHANGE_LINES = 6;

/** Written first and never shown: a lesson's phrases are taken from lines two people would say. */
export const exchangeSchema = z
  .array(z.object({ speaker: z.enum(["them", "you"]), text: z.string() }))
  .min(MIN_EXCHANGE_LINES)
  .max(MAX_EXCHANGE_LINES);

export const tableRowSchema = z.object({
  label: z.string(),
  labelMeaning: z.string().nullable(),
  model: z.string(),
  answer: z.string(),
  blank: z.boolean(),
});

export const patternTableSchema = z.object({
  prompt: z.string(),
  modelWord: z.string(),
  modelMeaning: z.string().nullable(),
  newWord: z.string(),
  newMeaning: z.string().nullable(),
  rows: z.array(tableRowSchema).min(2),
  choices: z.array(z.string()).min(2),
  explanation: z.string(),
});

export const theirLineSchema = z.object({
  text: z.string(),
  translation: z.string(),
  romanization: z.string().nullable(),
});

export const replySchema = sentenceSchema.omit({
  translationDistractors: true,
  speakingPrompt: true,
});

export const turnSchema = z.object({ them: theirLineSchema, cue: z.string(), reply: replySchema });

/** A thread is read again above each reply, so a chat stays short enough for a phone. */
export const MAX_CHAT_TURNS = 3;

export const conversationSchema = z.object({
  partner: z.string(),
  turns: z.array(turnSchema).min(1).max(MAX_CHAT_TURNS),
});

export const writingSchema = z.object({
  prompt: z.string(),
  answers: z.array(z.string()).min(1),
  /** The first answer in the language's romanization, which a learner may type instead. */
  romanization: z.string().nullable().optional(),
  keyPoints: z.array(z.string()).min(1),
});

/** Something already said to put another way, for another person or in another register. */
export const rewriteSchema = z.object({
  prompt: z.string(),
  answers: z.array(z.string()).min(1),
  keyPoints: z.array(z.string()).min(1),
});

/** A line the chapter leaves the learner with, and what they say it for. */
export const keyLineSchema = z.object({ line: z.string(), use: z.string() });

/**
 * Who the lines are about, each null when no line uses the name, and what else the lines write them
 * as.
 */
export const namesSchema = z.object({
  learner: z.string().nullable(),
  other: z.string().nullable(),
  forms: z.array(z.string()),
});

export const lessonSchema = z.object({
  names: namesSchema.nullable().optional(),
  passage: passageSchema.nullable().optional(),
  words: z.array(wordSchema),
  sentences: z.array(sentenceSchema).min(1),
  /** One turn, the first use of a word the learner has just met. */
  answer: conversationSchema.nullable().optional(),
  tip: z.object({ title: z.string(), steps: z.array(tipStepSchema).min(1) }).nullable(),
  moments: z.array(momentSchema).optional(),
  practice: z.array(practiceSchema),
  rewrites: z.array(rewriteSchema).optional(),
  patternTable: patternTableSchema.nullable(),
  conversation: conversationSchema.nullable(),
  /** A scene's other half, where what went wrong gets solved. */
  secondConversation: conversationSchema.nullable().optional(),
  writing: writingSchema.nullable(),
  keyLine: z.string().optional(),
  /** What a scene, which has no words of its own, leaves the learner with. */
  keyLines: z.array(keyLineSchema).optional(),
  description: z.string(),
});
/* oxlint-enable eslint/sort-keys */
