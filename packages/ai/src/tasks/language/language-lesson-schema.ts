import { isSameLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import {
  MAX_CHAT_TURNS,
  alsoRight,
  conversationSchema,
  exchangeSchema,
  keyLineSchema,
  type lessonSchema,
  momentSchema,
  namesSchema,
  passageSchema,
  patternTableSchema,
  practiceSchema,
  replySchema,
  rewriteSchema,
  sentenceSchema,
  tableRowSchema,
  theirLineSchema,
  tipStepSchema,
  turnSchema,
  wordSchema,
  writingSchema,
} from "./language-lesson-parts";
import {
  type LanguageLessonPlace,
  type LanguageLessonStageRules,
  readStageRules,
} from "./language-lesson-stage";

/**
 * What the call writes depends on the lesson's stage and on the pair. A learner who reads the app
 * in the language they're learning gets definitions instead of translations, nothing compared with
 * another language, and no copy of a sentence as its own translation, which code fills in.
 */
export type LessonShape = LanguageLessonStageRules & { sameLanguage: boolean };

export function readLessonShape(place: LanguageLessonPlace): LessonShape {
  return { ...readStageRules(place), sameLanguage: isSameLanguage(place) };
}

export type LanguageLessonContent = z.infer<typeof lessonSchema>;
export type LanguageLessonActivities = Pick<LanguageLessonContent, "conversation" | "patternTable">;
export type LanguageLessonTip = { tip: LessonTip };
export type LessonTip = NonNullable<LanguageLessonContent["tip"]>;

type Optional<TValue, TKey extends keyof TValue> = Omit<TValue, TKey> & Partial<Pick<TValue, TKey>>;
type PatternTable = NonNullable<LanguageLessonContent["patternTable"]>;

export type WrittenTip = Omit<LessonTip, "steps"> & {
  steps: Optional<LessonTip["steps"][number], "romanization" | "translation">[];
};

export type WrittenPatternTable = Optional<
  Omit<PatternTable, "rows">,
  "modelMeaning" | "newMeaning"
> & { rows: Optional<PatternTable["rows"][number], "labelMeaning">[] };

type Turn = z.infer<typeof turnSchema>;

type WrongOptions = "alsoRight" | "distractors";

export type WrittenConversation = {
  partner: string;
  turns: {
    them: Optional<Turn["them"], "romanization">;
    cue: string;
    reply: Optional<Turn["reply"], WrongOptions | "romanization" | "translation">;
  }[];
};

type Passage = NonNullable<LanguageLessonContent["passage"]>;

export type WrittenLanguageLesson = Pick<
  LanguageLessonContent,
  "description" | "keyLine" | "keyLines" | "names" | "rewrites"
> & {
  answer?: WrittenConversation;
  conversation?: WrittenConversation | null;
  moments?: Optional<NonNullable<LanguageLessonContent["moments"]>[number], WrongOptions>[];
  passage?: Optional<Passage, "translation">;
  practice?: Optional<LanguageLessonContent["practice"][number], WrongOptions>[];
  secondConversation?: WrittenConversation;
  sentences: Optional<
    LanguageLessonContent["sentences"][number],
    WrongOptions | "romanization" | "speakingPrompt" | "translation" | "translationDistractors"
  >[];
  tip?: WrittenTip;
  words?: Optional<LanguageLessonContent["words"][number], WrongOptions | "romanization">[];
  writing?: LanguageLessonContent["writing"];
};

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */

/** Where code picks the wrong options, the call says only which shown ones to leave out. */
function unwrittenOptions({ picksWrongOptions }: Pick<LessonShape, "picksWrongOptions">) {
  return picksWrongOptions ? { distractors: true as const } : { alsoRight: true as const };
}

const bothOptions = { alsoRight, distractors: z.array(z.string()).min(1) };

/** A same-language table has no meanings to give: its words and labels are already the learner's. */
function buildPatternTableSchema({
  sameLanguage,
}: Pick<LessonShape, "sameLanguage">): z.ZodType<WrittenPatternTable> {
  return sameLanguage
    ? patternTableSchema
        .omit({ modelMeaning: true, newMeaning: true })
        .extend({ rows: z.array(tableRowSchema.omit({ labelMeaning: true })).min(2) })
    : patternTableSchema;
}

function buildTipSchema({ romanizeLines, sameLanguage }: LessonShape): z.ZodType<WrittenTip> {
  const steps = tipStepSchema.omit({
    ...(romanizeLines ? {} : { romanization: true }),
    ...(sameLanguage ? { translation: true } : {}),
  });

  return z.object({ title: z.string(), steps: z.array(steps).min(1) });
}

export function buildTipOnlySchema(shape: LessonShape) {
  return z.object({ tip: buildTipSchema(shape) });
}

function buildConversationSchema(
  shape: LessonShape,
  { max = MAX_CHAT_TURNS, min = 2 }: { max?: number; min?: number } = {},
): z.ZodType<WrittenConversation> {
  const { romanizeLines, sameLanguage } = shape;

  const turn = turnSchema.extend({
    them: romanizeLines ? theirLineSchema : theirLineSchema.omit({ romanization: true }),
    reply: replySchema
      .extend(bothOptions)
      .omit({
        ...unwrittenOptions(shape),
        ...(romanizeLines ? {} : { romanization: true }),
        ...(sameLanguage ? { translation: true } : {}),
      }),
  });

  return conversationSchema.extend({ turns: z.array(turn).min(min).max(max) });
}

function buildWordsSchema({ picksWrongOptions, romanize }: LessonShape) {
  const { pronunciation } = wordSchema.shape;

  const word = wordSchema
    .required({ readingIpa: true, use: true })
    .extend({ pronunciation: picksWrongOptions ? pronunciation.unwrap() : pronunciation })
    .omit({ alsoRight: true, distractors: true, ...(romanize ? {} : { romanization: true }) });

  return z.array(word).min(2);
}

function buildSentencesSchema(shape: LessonShape) {
  const { picksWrongOptions, romanizeLines, sameLanguage } = shape;

  const sentence = sentenceSchema
    .extend({ alsoRight })
    .omit({
      ...unwrittenOptions(shape),
      ...(romanizeLines ? {} : { romanization: true }),
      ...(sameLanguage ? { translation: true } : { speakingPrompt: true }),
      ...(sameLanguage || picksWrongOptions ? { translationDistractors: true } : {}),
    });

  return z.array(sentence).min(1);
}

/** A model writes fields in order: the options first, so the sentence is written around them all. */
const { answer, distractors, ...blank } = practiceSchema.shape;
const advancedPracticeSchema = z.object({ answer, distractors, ...blank });

function buildPracticeSchema(shape: LessonShape) {
  const item = (shape.stage === "proficient" ? advancedPracticeSchema : practiceSchema)
    .required({ romanization: true })
    .extend(bothOptions)
    .omit({ ...unwrittenOptions(shape), ...(shape.romanizeLines ? {} : { romanization: true }) });

  return z.array(item).min(1);
}

function listUnwritten(shape: LessonShape, planned: boolean) {
  const { picksWrongOptions, scene, stage, usesTiles, writes } = shape;
  const reads = !scene && !picksWrongOptions;
  const isFirst = stage === "first";

  return {
    ...(planned && !reads ? {} : { exchange: true as const }),
    ...(picksWrongOptions ? {} : { names: true as const }),
    ...(reads ? {} : { passage: true as const }),
    ...(scene
      ? { answer: true as const, keyLine: true as const, tip: true as const, words: true as const }
      : { keyLines: true as const, secondConversation: true as const }),
    ...(isFirst && !scene ? {} : { moments: true as const }),
    ...(isFirst || scene ? { practice: true as const } : {}),
    ...(stage === "proficient" && !scene ? {} : { rewrites: true as const }),
    ...(usesTiles ? {} : { answer: true as const, conversation: true as const }),
    ...(writes ? {} : { writing: true as const }),
  };
}

/**
 * A course's first lessons keep their chat to two turns, which leaves room to say its lines again,
 * and a third only settles one left open.
 */
const FIRST_CHAT_TURNS = 2;

/** A fix leaves out the exchange a lesson was planned from: its lines are already in the lesson. */
export function buildLessonSchema(
  shape: LessonShape,
  { planned = true }: { planned?: boolean } = {},
): z.ZodType<WrittenLanguageLesson> {
  const { romanize, sameLanguage, scene, stage } = shape;
  const min = stage === "first" && !scene ? FIRST_CHAT_TURNS : MAX_CHAT_TURNS;
  const chat = buildConversationSchema(shape, { min });

  return z
    .object({
      exchange: exchangeSchema,
      names: namesSchema,
      passage: passageSchema.omit(sameLanguage ? { translation: true } : {}),
      words: buildWordsSchema(shape),
      sentences: buildSentencesSchema(shape),
      answer: buildConversationSchema(shape, { max: 1, min: 1 }),
      tip: buildTipSchema(shape),
      moments: z.array(momentSchema.extend(bothOptions).omit(unwrittenOptions(shape))).min(1),
      practice: buildPracticeSchema(shape),
      rewrites: z.array(rewriteSchema).min(1),
      conversation: chat,
      secondConversation: chat,
      writing: writingSchema
        .required({ romanization: true })
        .omit(romanize ? {} : { romanization: true }),
      keyLine: z.string(),
      keyLines: z.array(keyLineSchema).min(2),
      description: z.string(),
    })
    .omit(listUnwritten(shape, planned));
}

export function buildActivitiesSchema(shape: LessonShape) {
  return z.object({
    patternTable: buildPatternTableSchema(shape).nullable(),
    conversation: buildConversationSchema(shape).nullable(),
  });
}
/* oxlint-enable eslint/sort-keys */
