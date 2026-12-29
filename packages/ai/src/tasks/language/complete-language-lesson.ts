import {
  type LanguageLessonContent,
  type LessonShape,
  type LessonTip,
  type WrittenConversation,
  type WrittenLanguageLesson,
  type WrittenPatternTable,
  type WrittenTip,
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

export function completeTip(tip: WrittenTip): LessonTip {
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
    answer: completeConversation(written.answer ?? null),
    conversation: completeConversation(written.conversation ?? null),
    description: written.description,
    keyLine: written.keyLine,
    keyLines: written.keyLines ?? [],
    moments: (written.moments ?? []).map((moment) => withWrongOptions(moment)),
    names: written.names ?? [],
    passage: passage ? { ...passage, translation: passage.translation ?? passage.text } : null,
    patternTable: null,
    practice: (written.practice ?? []).map((item) => withWrongOptions(item)),
    rewrites: written.rewrites ?? [],
    secondConversation: completeConversation(written.secondConversation ?? null),
    sentences: written.sentences.map((sentence) => ({
      ...withWrongOptions(sentence),
      romanization: sentence.romanization ?? null,
      speakingPrompt: sentence.speakingPrompt ?? null,
      translation: sentence.translation ?? sentence.sentence,
      translationDistractors: sentence.translationDistractors ?? sentence.distractors ?? [],
    })),
    tip: written.tip ? completeTip(written.tip) : null,
    words: (written.words ?? []).map((word) => ({
      ...withWrongOptions(word),
      romanization: word.romanization ?? null,
    })),
    writing: written.writing ?? null,
  };
}

type Conversation = LanguageLessonContent["conversation"];

/** Leaves out what's empty, which a call at the lesson's stage was never asked for. */
function listed<TItem>(items: readonly TItem[] | undefined): readonly TItem[] | undefined {
  return items?.length ? items : undefined;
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

  const toWrittenChat = (chat: Conversation | undefined) =>
    chat
      ? {
          ...chat,
          turns: chat.turns.map((turn) => ({
            ...turn,
            reply: { ...turn.reply, ...ownReading, ...ownMeaning, ...ownOptions },
            them: { ...turn.them, ...ownReading },
          })),
        }
      : undefined;

  return {
    ...lesson,
    answer: toWrittenChat(lesson.answer),
    conversation: toWrittenChat(lesson.conversation),
    keyLines: listed(lesson.keyLines),
    moments: listed(lesson.moments?.map((moment) => ({ ...moment, ...ownOptions }))),
    names: picksWrongOptions ? (lesson.names ?? []) : undefined,
    passage: lesson.passage ? { ...lesson.passage, ...ownMeaning } : undefined,
    patternTable: undefined,
    practice: listed(lesson.practice.map((item) => ({ ...item, ...ownReading, ...ownOptions }))),
    rewrites: listed(lesson.rewrites),
    secondConversation: toWrittenChat(lesson.secondConversation),
    sentences: lesson.sentences.map((sentence) => ({
      ...sentence,
      ...ownReading,
      ...ownMeaning,
      ...ownOptions,
      ...(sameLanguage ? { translationDistractors: undefined } : { speakingPrompt: undefined }),
    })),
    tip: lesson.tip
      ? {
          ...lesson.tip,
          steps: lesson.tip.steps.map((step) => ({ ...step, ...ownReading, ...ownMeaning })),
        }
      : undefined,
    words: listed(
      lesson.words.map((word) => ({
        ...word,
        alsoRight: undefined,
        distractors: undefined,
        ...(romanize ? {} : { romanization: undefined }),
      })),
    ),
    writing: lesson.writing ?? undefined,
  };
}
