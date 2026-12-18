import { aimForCharacters } from "@zoonk/utils/character-target";
import { isSameLanguage, usesNonLatinScript } from "@zoonk/utils/languages";
import { getReadingScripts } from "@zoonk/utils/reading-script";
import { z } from "zod";

/**
 * What the call writes depends on the pair. A learner who reads the app in the language they're
 * learning gets definitions instead of translations, nothing compared with another language, and
 * no copy of a sentence as its own translation, which code fills in. Only a language written in
 * one non-Latin script gets a romanization from the writer: code drops one for Latin text and
 * writes Serbian's from its Cyrillic.
 */
export type LessonShape = { romanize: boolean; sameLanguage: boolean };

export function readLessonShape({
  learnerLanguage,
  targetLanguage,
}: {
  learnerLanguage: string;
  targetLanguage: string;
}): LessonShape {
  return {
    romanize: usesNonLatinScript(targetLanguage) && getReadingScripts(targetLanguage).length === 0,
    sameLanguage: isSameLanguage({ learnerLanguage, targetLanguage }),
  };
}

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: words come before the sentences that use them, and the tip before its practice and pattern. */
const wordSchema = z.object({
  word: z.string(),
  translation: z.string(),
  pronunciation: z.string(),
  readingIpa: z.string().nullable().optional(),
  romanization: z.string().nullable(),
  tip: z.string().nullable(),
  note: z.string().nullable(),
  distractors: z.array(z.string()).min(1),
});

const sentenceSchema = z.object({
  sentence: z.string(),
  translation: z.string(),
  explanation: z.string(),
  romanization: z.string().nullable(),
  distractors: z.array(z.string()),
  translationDistractors: z.array(z.string()),
  speakingPrompt: z.string().nullable(),
});

/** A tip step is one line on a phone, over the sentence that shows it. */
const TIP_STEP_TARGET = 40;

const tipStepSchema = z.object({
  text: aimForCharacters(z.string(), TIP_STEP_TARGET),
  sentence: z.string(),
  translation: z.string(),
  romanization: z.string().nullable(),
  marks: z.array(z.string()),
  mistake: z.string().nullable(),
});

const practiceSchema = z.object({
  question: z.string().nullable(),
  template: z.string(),
  answer: z.string(),
  distractors: z.array(z.string()).min(1),
  feedback: z.string(),
});

const tableRowSchema = z.object({
  label: z.string(),
  labelMeaning: z.string().nullable(),
  model: z.string(),
  answer: z.string(),
  blank: z.boolean(),
});

const patternTableSchema = z.object({
  prompt: z.string(),
  modelWord: z.string(),
  modelMeaning: z.string().nullable(),
  newWord: z.string(),
  newMeaning: z.string().nullable(),
  rows: z.array(tableRowSchema).min(2),
  choices: z.array(z.string()).min(2),
  explanation: z.string(),
});

const theirLineSchema = z.object({
  text: z.string(),
  translation: z.string(),
  romanization: z.string().nullable(),
});

const replySchema = sentenceSchema.omit({ translationDistractors: true, speakingPrompt: true });

const turnSchema = z.object({ them: theirLineSchema, cue: z.string(), reply: replySchema });

const conversationSchema = z.object({
  partner: z.string(),
  turns: z.array(turnSchema).min(2).max(3),
});

const schema = z.object({
  words: z.array(wordSchema).min(1),
  sentences: z.array(sentenceSchema).min(1),
  tip: z.object({ title: z.string(), steps: z.array(tipStepSchema).min(2) }),
  practice: z.array(practiceSchema).min(1),
  patternTable: patternTableSchema.nullable(),
  conversation: conversationSchema.nullable(),
  writing: z.object({
    prompt: z.string(),
    answers: z.array(z.string()).min(1),
    keyPoints: z.array(z.string()).min(1),
  }),
  summary: z.array(z.string()).min(1),
});
/* oxlint-enable eslint/sort-keys */

export type LanguageLessonContent = z.infer<typeof schema>;
export type LanguageLessonActivities = Pick<LanguageLessonContent, "conversation" | "patternTable">;
export type LanguageLessonTip = Pick<LanguageLessonContent, "tip">;

type Optional<TValue, TKey extends keyof TValue> = Omit<TValue, TKey> & Partial<Pick<TValue, TKey>>;
type PatternTable = NonNullable<LanguageLessonContent["patternTable"]>;

type WrittenTip = Omit<LanguageLessonContent["tip"], "steps"> & {
  steps: Optional<LanguageLessonContent["tip"]["steps"][number], "romanization" | "translation">[];
};

type WrittenPatternTable = Optional<Omit<PatternTable, "rows">, "modelMeaning" | "newMeaning"> & {
  rows: Optional<PatternTable["rows"][number], "labelMeaning">[];
};

type Turn = z.infer<typeof turnSchema>;

type WrittenConversation = {
  partner: string;
  turns: {
    them: Optional<Turn["them"], "romanization">;
    cue: string;
    reply: Optional<Turn["reply"], "romanization" | "translation">;
  }[];
};

type WrittenLanguageLesson = Omit<
  LanguageLessonContent,
  "conversation" | "patternTable" | "sentences" | "tip" | "words"
> & {
  conversation: WrittenConversation | null;
  words: Optional<LanguageLessonContent["words"][number], "romanization">[];
  sentences: Optional<
    LanguageLessonContent["sentences"][number],
    "romanization" | "translation" | "translationDistractors"
  >[];
  tip: WrittenTip;
  patternTable: WrittenPatternTable | null;
};

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order. */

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

function buildTipSchema({ romanize, sameLanguage }: LessonShape): z.ZodType<WrittenTip> {
  const steps = tipStepSchema.omit({
    ...(romanize ? {} : { romanization: true }),
    ...(sameLanguage ? { translation: true } : {}),
  });

  return z.object({ title: z.string(), steps: z.array(steps).min(2) });
}

export function buildTipOnlySchema(shape: LessonShape) {
  return z.object({ tip: buildTipSchema(shape) });
}

function buildConversationSchema({
  romanize,
  sameLanguage,
}: LessonShape): z.ZodType<WrittenConversation> {
  const turn = turnSchema.extend({
    them: romanize ? theirLineSchema : theirLineSchema.omit({ romanization: true }),
    reply: replySchema.omit({
      ...(romanize ? {} : { romanization: true }),
      ...(sameLanguage ? { translation: true } : {}),
    }),
  });

  return conversationSchema.extend({ turns: z.array(turn).min(2).max(3) });
}

export function buildLessonSchema({
  romanize,
  sameLanguage,
}: LessonShape): z.ZodType<WrittenLanguageLesson> {
  const writtenWord = wordSchema.required({ readingIpa: true });
  const words = romanize ? writtenWord : writtenWord.omit({ romanization: true });

  const sentences = sentenceSchema.omit({
    ...(romanize ? {} : { romanization: true }),
    ...(sameLanguage ? { translation: true, translationDistractors: true } : {}),
  });

  return schema.extend({
    words: z.array(words).min(1),
    sentences: z.array(sentences).min(1),
    tip: buildTipSchema({ romanize, sameLanguage }),
    patternTable: buildPatternTableSchema({ sameLanguage }).nullable(),
    conversation: buildConversationSchema({ romanize, sameLanguage }).nullable(),
  });
}

export function buildActivitiesSchema(shape: LessonShape) {
  return z.object({
    patternTable: buildPatternTableSchema(shape).nullable(),
    conversation: buildConversationSchema(shape).nullable(),
  });
}
/* oxlint-enable eslint/sort-keys */

export function completeConversation(
  written: WrittenConversation | null,
): LanguageLessonContent["conversation"] {
  return (
    written && {
      partner: written.partner,
      turns: written.turns.map(({ cue, reply, them }) => ({
        cue,
        reply: {
          ...reply,
          romanization: reply.romanization ?? null,
          translation: reply.translation ?? reply.sentence,
        },
        them: { ...them, romanization: them.romanization ?? null },
      })),
    }
  );
}

export function completePatternTable(
  table: WrittenPatternTable | null,
): LanguageLessonContent["patternTable"] {
  return (
    table && {
      ...table,
      modelMeaning: table.modelMeaning ?? null,
      newMeaning: table.newMeaning ?? null,
      rows: table.rows.map((row) => ({ ...row, labelMeaning: row.labelMeaning ?? null })),
    }
  );
}

export function completeTip(tip: WrittenTip): LanguageLessonContent["tip"] {
  return {
    ...tip,
    steps: tip.steps.map((step) => ({
      ...step,
      romanization: step.romanization ?? null,
      translation: step.translation ?? step.sentence,
    })),
  };
}

/** Fills in what the call didn't write: a same-language sentence is its own translation. */
export function completeLesson(written: WrittenLanguageLesson): LanguageLessonContent {
  return {
    ...written,
    conversation: completeConversation(written.conversation),
    patternTable: completePatternTable(written.patternTable),
    sentences: written.sentences.map((sentence) => ({
      ...sentence,
      romanization: sentence.romanization ?? null,
      translation: sentence.translation ?? sentence.sentence,
      translationDistractors: sentence.translationDistractors ?? sentence.distractors,
    })),
    tip: completeTip(written.tip),
    words: written.words.map((word) => ({ ...word, romanization: word.romanization ?? null })),
  };
}

/** The lesson as the call writes it, so a fix reads it in its own output format. */
export function toWrittenShape({
  lesson,
  shape,
}: {
  lesson: LanguageLessonContent;
  shape: LessonShape;
}): unknown {
  const { romanize, sameLanguage } = shape;

  return {
    ...lesson,
    conversation: lesson.conversation && buildConversationSchema(shape).parse(lesson.conversation),
    patternTable: lesson.patternTable && {
      ...lesson.patternTable,
      ...(sameLanguage ? { modelMeaning: undefined, newMeaning: undefined } : {}),
      rows: lesson.patternTable.rows.map((row) =>
        sameLanguage ? { ...row, labelMeaning: undefined } : row,
      ),
    },
    sentences: lesson.sentences.map((sentence) => ({
      ...sentence,
      ...(romanize ? {} : { romanization: undefined }),
      ...(sameLanguage ? { translation: undefined, translationDistractors: undefined } : {}),
    })),
    tip: {
      ...lesson.tip,
      steps: lesson.tip.steps.map((step) => ({
        ...step,
        ...(romanize ? {} : { romanization: undefined }),
        ...(sameLanguage ? { translation: undefined } : {}),
      })),
    },
    words: lesson.words.map((word) => (romanize ? word : { ...word, romanization: undefined })),
  };
}
