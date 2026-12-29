import { isSameLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import {
  alsoRight,
  conversationSchema,
  exchangeSchema,
  type lessonSchema,
  momentSchema,
  passageSchema,
  patternTableSchema,
  practiceSchema,
  replySchema,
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
 * What the call writes depends on the lesson's stage and on the pair. A learner who reads the app in
 * the language they're learning gets definitions instead of translations, nothing compared with
 * another language, and no copy of a sentence as its own translation, which code fills in.
 */
export type LessonShape = LanguageLessonStageRules & { sameLanguage: boolean };

export function readLessonShape(place: LanguageLessonPlace): LessonShape {
  return { ...readStageRules(place), sameLanguage: isSameLanguage(place) };
}

export type LanguageLessonContent = z.infer<typeof lessonSchema>;
export type LanguageLessonActivities = Pick<LanguageLessonContent, "conversation" | "patternTable">;
export type LanguageLessonTip = Pick<LanguageLessonContent, "tip">;

type Optional<TValue, TKey extends keyof TValue> = Omit<TValue, TKey> & Partial<Pick<TValue, TKey>>;
type PatternTable = NonNullable<LanguageLessonContent["patternTable"]>;

export type WrittenTip = Omit<LanguageLessonContent["tip"], "steps"> & {
  steps: Optional<LanguageLessonContent["tip"]["steps"][number], "romanization" | "translation">[];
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
  "description" | "names" | "summary"
> & {
  conversation?: WrittenConversation | null;
  moments?: Optional<NonNullable<LanguageLessonContent["moments"]>[number], WrongOptions>[];
  passage?: Optional<Passage, "translation">;
  patternTable?: WrittenPatternTable | null;
  practice?: Optional<LanguageLessonContent["practice"][number], WrongOptions>[];
  sentences: Optional<
    LanguageLessonContent["sentences"][number],
    WrongOptions | "romanization" | "translation" | "translationDistractors"
  >[];
  tip: WrittenTip;
  words: Optional<LanguageLessonContent["words"][number], WrongOptions | "romanization">[];
  writing?: LanguageLessonContent["writing"];
};

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */

/** Where code picks the wrong options, the call says only which shown ones to leave out. */
function unwrittenOptions({ picksWrongOptions }: Pick<LessonShape, "picksWrongOptions">) {
  return picksWrongOptions ? { distractors: true as const } : { alsoRight: true as const };
}

const bothOptions = { alsoRight, distractors: z.array(z.string()).min(1) };

/** A same-language table has no meanings to give: its words and labels are already the learner's. */
export function buildPatternTableSchema({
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

  return z.object({ title: z.string(), steps: z.array(steps).min(2) });
}

export function buildTipOnlySchema(shape: LessonShape) {
  return z.object({ tip: buildTipSchema(shape) });
}

function buildConversationSchema(shape: LessonShape): z.ZodType<WrittenConversation> {
  const { romanizeLines, sameLanguage, stage } = shape;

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

  return conversationSchema.extend({
    turns: z
      .array(turn)
      .min(2)
      .max(stage === "first" ? 2 : 3),
  });
}

function buildWordsSchema(shape: LessonShape) {
  const word = wordSchema
    .required({ readingIpa: true })
    .extend(bothOptions)
    .omit({ ...unwrittenOptions(shape), ...(shape.romanize ? {} : { romanization: true }) });

  return z.array(word).min(1);
}

function buildSentencesSchema(shape: LessonShape) {
  const { picksWrongOptions, romanizeLines, sameLanguage } = shape;

  const sentence = sentenceSchema
    .extend({ alsoRight })
    .omit({
      ...unwrittenOptions(shape),
      ...(romanizeLines ? {} : { romanization: true }),
      ...(sameLanguage ? { translation: true } : {}),
      ...(sameLanguage || picksWrongOptions ? { translationDistractors: true } : {}),
    });

  return z.array(sentence).min(1);
}

function buildPracticeSchema(shape: LessonShape) {
  const item = practiceSchema
    .required({ romanization: true })
    .extend(bothOptions)
    .omit({ ...unwrittenOptions(shape), ...(shape.romanizeLines ? {} : { romanization: true }) });

  return z.array(item).min(1);
}

/** What a call at the lesson's stage doesn't write. */
function listUnwritten(shape: LessonShape, planned: boolean) {
  const { builds, picksWrongOptions, stage, writes } = shape;
  const isFirst = stage === "first";
  const hasTable = stage === "basic" || stage === "independent";

  return {
    ...(picksWrongOptions ? { passage: true as const } : { names: true as const }),
    ...(picksWrongOptions && planned ? {} : { exchange: true as const }),
    ...(isFirst ? { practice: true as const } : { moments: true as const }),
    ...(hasTable ? {} : { patternTable: true as const }),
    ...(builds && stage !== "proficient" ? {} : { conversation: true as const }),
    ...(writes ? {} : { writing: true as const }),
  };
}

/** A fix leaves out the exchange a lesson was planned from: its lines are already in the lesson. */
export function buildLessonSchema(
  shape: LessonShape,
  { planned = true }: { planned?: boolean } = {},
): z.ZodType<WrittenLanguageLesson> {
  const { romanize, sameLanguage, stage } = shape;
  const conversation = buildConversationSchema(shape);

  return z
    .object({
      exchange: exchangeSchema,
      names: z.array(z.string()),
      passage: passageSchema.omit(sameLanguage ? { translation: true } : {}),
      words: buildWordsSchema(shape),
      sentences: buildSentencesSchema(shape),
      tip: buildTipSchema(shape),
      moments: z.array(momentSchema.extend(bothOptions).omit(unwrittenOptions(shape))).min(1),
      practice: buildPracticeSchema(shape),
      patternTable: buildPatternTableSchema(shape).nullable(),
      conversation: stage === "first" ? conversation : conversation.nullable(),
      writing: writingSchema
        .required({ romanization: true })
        .omit(romanize ? {} : { romanization: true }),
      summary: z.array(z.string()).min(1),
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
