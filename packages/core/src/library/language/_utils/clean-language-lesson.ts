import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { fillBlankSentence } from "../../../player/contracts/check-answer";
import {
  cleanKeyLines,
  cleanMoments,
  cleanNames,
  cleanPassage,
  cleanRewrites,
  cleanWriting,
} from "./clean-lesson-parts";
import {
  cleanAlsoRight,
  cleanOptional,
  cleanPlainLine,
  cleanProse,
  cleanRomanization,
  cleanText,
  hasMeaning,
  withoutWordsOf,
} from "./clean-lesson-text";
import { MAX_TIP_STEPS } from "./grammar-tip";
import { cleanMarks } from "./tip-marks";
import { readingKey } from "./word-reading";

type CleanLessonInput = {
  content: LanguageLessonContent;
  knownReadings?: readonly { word: string; readingKey: string }[];
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
};

/**
 * How to make a sound goes with the respelling that shows it, and a lesson says it on one card: the
 * same "o" ends "buongiorno" and "mi chiamo".
 */
function withUsefulTips(cards: LanguageLessonContent["words"]): LanguageLessonContent["words"] {
  const given = new Set<string>();

  return cards.map((card) => {
    if (!card.tip || !card.pronunciation || given.has(card.tip)) {
      return { ...card, tip: null };
    }

    given.add(card.tip);
    return card;
  });
}

function cleanWords({
  content,
  knownReadings,
  knownWords,
  sameLanguage,
  targetLanguage,
}: CleanLessonInput): LanguageLessonContent["words"] {
  const known = new Set(knownWords.map((word) => normalizeDistractorKey(word)));

  function alreadyKnown(card: LanguageLessonContent["words"][number]) {
    const key = normalizeDistractorKey(card.word);

    if (!known.has(key) || !knownReadings) {
      return known.has(key);
    }

    const reading = readingKey({
      language: targetLanguage,
      readingIpa: card.readingIpa,
      romanization: card.romanization,
    });

    return knownReadings.some(
      (row) => normalizeDistractorKey(row.word) === key && row.readingKey === reading,
    );
  }

  const words = uniqueBy(
    content.words
      .map((word) => ({
        ...word,
        translation: cleanText(word.translation),
        ...(word.use && { use: cleanPlainLine(word.use) }),
        word: cleanText(word.word),
      }))
      .filter((word) => normalizeDistractorKey(word.word)),
    (word) => normalizeDistractorKey(word.word),
  ).filter((word) => hasMeaning({ sameLanguage, word }) && !alreadyKnown(word));

  const lessonKeys = new Set(words.map((word) => normalizeDistractorKey(word.word)));

  const cards = words.map((word) => ({
    ...word,
    ...cleanAlsoRight(word),
    distractors: sanitizeDistractors({
      distractors: word.distractors.map((value) => repairPlainText(value)),
      input: word.word,
      shape: "any",
    }).filter((distractor) => !lessonKeys.has(normalizeDistractorKey(distractor))),
    note: cleanProse(word.note ?? "") || null,
    pronunciation: cleanOptional(word.pronunciation),
    romanization: cleanRomanization({
      language: targetLanguage,
      romanization: word.romanization,
      text: word.word,
    }),
    tip: cleanProse(word.tip ?? "") || null,
  }));

  return withUsefulTips(cards);
}

function cleanSentence(
  row: Pick<
    LanguageLessonContent["sentences"][number],
    "alsoRight" | "sentence" | "translation" | "explanation" | "distractors" | "romanization"
  >,
  language: string,
) {
  const sentence = cleanText(row.sentence);
  const { distractors, romanization } = row;

  return {
    ...cleanAlsoRight(row),
    distractors: withoutWordsOf({ distractors, text: sentence }),
    explanation: cleanProse(row.explanation),
    romanization: cleanRomanization({ language, romanization, text: sentence }),
    sentence,
    translation: cleanText(row.translation),
  };
}

function cleanSentences({ content, targetLanguage }: CleanLessonInput) {
  const sentences = content.sentences
    .map((row) => ({ ...row, ...cleanSentence(row, targetLanguage) }))
    .filter((row) => normalizeDistractorKey(row.sentence));

  return uniqueBy(sentences, (sentence) => normalizeDistractorKey(sentence.sentence))
    .filter((sentence) => sentence.translation && sentence.explanation)
    .map((sentence) => ({
      ...sentence,
      speakingPrompt: cleanOptional(sentence.speakingPrompt),
      translationDistractors: withoutWordsOf({
        distractors: sentence.translationDistractors,
        text: sentence.translation,
      }),
    }));
}

function cleanPractice({
  content,
  targetLanguage,
}: CleanLessonInput): LanguageLessonContent["practice"] {
  return content.practice
    .map((item) => ({
      ...item,
      ...cleanAlsoRight(item),
      answer: cleanText(item.answer),
      distractors: sanitizeDistractors({
        distractors: item.distractors.map((value) => repairPlainText(value)),
        input: cleanText(item.answer),
        shape: "any",
      }),
      feedback: cleanProse(item.feedback),
      question: cleanOptional(item.question),
      romanization: cleanRomanization({
        language: targetLanguage,
        romanization: item.romanization ?? null,
        text: fillBlankSentence(cleanText(item.template), [cleanText(item.answer)]),
      }),
      template: cleanText(item.template),
    }))
    .filter((item) => item.answer && item.feedback && item.template.split("[BLANK]").length === 2);
}

function cleanPatternTable(
  table: LanguageLessonContent["patternTable"],
): LanguageLessonContent["patternTable"] {
  return (
    table && {
      choices: table.choices.map(cleanText),
      explanation: cleanProse(table.explanation),
      modelMeaning: cleanOptional(table.modelMeaning),
      modelWord: cleanText(table.modelWord),
      newMeaning: cleanOptional(table.newMeaning),
      newWord: cleanText(table.newWord),
      prompt: cleanText(table.prompt),
      rows: table.rows.map((row) => ({
        answer: cleanText(row.answer),
        blank: row.blank,
        label: cleanText(row.label),
        labelMeaning: cleanOptional(row.labelMeaning),
        model: cleanText(row.model),
      })),
    }
  );
}

function cleanConversation(
  conversation: LanguageLessonContent["conversation"],
  language: string,
): LanguageLessonContent["conversation"] {
  return (
    conversation && {
      partner: cleanPlainLine(conversation.partner),
      turns: conversation.turns.map(({ cue, reply, them }) => {
        const text = cleanText(them.text);

        return {
          cue: cleanPlainLine(cue),
          reply: cleanSentence(reply, language),
          them: {
            romanization: cleanRomanization({ language, romanization: them.romanization, text }),
            text,
            translation: cleanText(them.translation),
          },
        };
      }),
    }
  );
}

type LessonTip = NonNullable<LanguageLessonContent["tip"]>;

export function cleanLanguageTip({
  tip,
  sameLanguage,
  targetLanguage,
}: {
  tip: LessonTip;
  sameLanguage: boolean;
  targetLanguage: string;
}): LessonTip {
  const steps = tip.steps.map((step): LessonTip["steps"][number] => {
    const sentence = cleanText(step.sentence);
    const mistake = cleanOptional(step.mistake);

    return {
      marks: cleanMarks({
        language: targetLanguage,
        marks: step.marks.map(repairPlainText),
        sentence,
      }),
      mistake: mistake === sentence ? null : mistake,
      romanization: cleanRomanization({
        language: targetLanguage,
        romanization: step.romanization,
        text: sentence,
      }),
      sentence,
      text: cleanPlainLine(step.text),
      translation: sameLanguage ? sentence : cleanText(step.translation),
    };
  });

  const firstMistake = steps.findIndex((step) => step.mistake);

  return {
    steps: steps
      .map((step, index) => (index === firstMistake ? step : { ...step, mistake: null }))
      .filter((step) => step.text && step.sentence && step.translation)
      .slice(0, MAX_TIP_STEPS),
    title: cleanPlainLine(tip.title),
  };
}

export function cleanLanguageActivities(
  activities: LanguageLessonActivities,
  language: string,
): LanguageLessonActivities {
  return {
    conversation: cleanConversation(activities.conversation, language),
    patternTable: cleanPatternTable(activities.patternTable),
  };
}

export function cleanLanguageLesson(input: CleanLessonInput): LanguageLessonContent {
  const { content, sameLanguage, targetLanguage } = input;

  return {
    ...cleanLanguageActivities(content, targetLanguage),
    answer: cleanConversation(content.answer ?? null, targetLanguage),
    description: cleanPlainLine(content.description),
    keyLine: content.keyLine && cleanText(content.keyLine),
    keyLines: cleanKeyLines(content),
    moments: cleanMoments(content),
    names: cleanNames(content),
    passage: cleanPassage(content),
    practice: cleanPractice(input),
    rewrites: cleanRewrites(content),
    secondConversation: cleanConversation(content.secondConversation ?? null, targetLanguage),
    sentences: cleanSentences(input),
    tip: content.tip && cleanLanguageTip({ sameLanguage, targetLanguage, tip: content.tip }),
    words: cleanWords(input),
    writing: cleanWriting(content),
  };
}
