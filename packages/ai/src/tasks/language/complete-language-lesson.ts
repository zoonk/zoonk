import {
  type LanguageLessonContent,
  type LessonShape,
  type WrittenConversation,
  type WrittenLanguageLesson,
  type WrittenPatternTable,
  type WrittenTip,
  buildPatternTableSchema,
} from "./language-lesson-schema";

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
          distractors: reply.distractors ?? [],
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

function withWrongOptions<TItem extends { distractors?: string[] }>(item: TItem) {
  return { ...item, distractors: item.distractors ?? [] };
}

/**
 * Fills in what the call didn't write: the parts its stage leaves out, the wrong options code picks
 * later, and a same-language sentence, which is its own translation.
 */
export function completeLesson(written: WrittenLanguageLesson): LanguageLessonContent {
  const { passage } = written;

  return {
    conversation: completeConversation(written.conversation ?? null),
    description: written.description,
    moments: (written.moments ?? []).map((moment) => withWrongOptions(moment)),
    names: written.names ?? [],
    passage: passage ? { ...passage, translation: passage.translation ?? passage.text } : null,
    patternTable: completePatternTable(written.patternTable ?? null),
    practice: (written.practice ?? []).map((item) => withWrongOptions(item)),
    sentences: written.sentences.map((sentence) => ({
      ...withWrongOptions(sentence),
      romanization: sentence.romanization ?? null,
      translation: sentence.translation ?? sentence.sentence,
      translationDistractors: sentence.translationDistractors ?? sentence.distractors ?? [],
    })),
    summary: written.summary,
    tip: completeTip(written.tip),
    words: written.words.map((word) => ({
      ...withWrongOptions(word),
      romanization: word.romanization ?? null,
    })),
    writing: written.writing ?? null,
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
  const { picksWrongOptions, romanize, romanizeLines, sameLanguage } = shape;
  const ownReading = romanizeLines ? {} : { romanization: undefined };
  const ownMeaning = sameLanguage ? { translation: undefined } : {};

  const ownOptions = picksWrongOptions
    ? { distractors: undefined, translationDistractors: undefined }
    : { alsoRight: undefined };

  return {
    ...lesson,
    conversation: lesson.conversation && {
      ...lesson.conversation,
      turns: lesson.conversation.turns.map((turn) => ({
        ...turn,
        reply: { ...turn.reply, ...ownReading, ...ownMeaning, ...ownOptions },
        them: { ...turn.them, ...ownReading },
      })),
    },
    moments: lesson.moments?.length
      ? lesson.moments.map((moment) => ({ ...moment, ...ownOptions }))
      : undefined,
    names: picksWrongOptions ? (lesson.names ?? []) : undefined,
    passage: lesson.passage ? { ...lesson.passage, ...ownMeaning } : undefined,
    patternTable: lesson.patternTable && buildPatternTableSchema(shape).parse(lesson.patternTable),
    practice: lesson.practice.map((item) => ({ ...item, ...ownReading, ...ownOptions })),
    sentences: lesson.sentences.map((sentence) => ({
      ...sentence,
      ...ownReading,
      ...ownMeaning,
      ...ownOptions,
      ...(sameLanguage ? { translationDistractors: undefined } : {}),
    })),
    tip: {
      ...lesson.tip,
      steps: lesson.tip.steps.map((step) => ({ ...step, ...ownReading, ...ownMeaning })),
    },
    words: lesson.words.map((word) => ({
      ...word,
      ...(romanize ? {} : { romanization: undefined }),
      ...ownOptions,
    })),
    writing: lesson.writing ?? undefined,
  };
}
