import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { uniqueBy } from "@zoonk/utils/unique-by";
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

const BLANK = "[BLANK]";

type CleanLessonInput = {
  content: LanguageLessonContent;
  knownReadings?: readonly { word: string; readingKey: string }[];
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
};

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
        word: cleanText(word.word),
      }))
      .filter((word) => normalizeDistractorKey(word.word)),
    (word) => normalizeDistractorKey(word.word),
  ).filter((word) => hasMeaning({ sameLanguage, word }) && !alreadyKnown(word));

  const lessonKeys = new Set(words.map((word) => normalizeDistractorKey(word.word)));

  return words.map((word) => ({
    ...word,
    ...cleanAlsoRight(word),
    distractors: sanitizeDistractors({
      distractors: word.distractors.map((value) => repairPlainText(value)),
      input: word.word,
      shape: "any",
    }).filter((distractor) => !lessonKeys.has(normalizeDistractorKey(distractor))),
    note: cleanProse(word.note ?? "") || null,
    pronunciation: cleanText(word.pronunciation),
    romanization: cleanRomanization({
      language: targetLanguage,
      romanization: word.romanization,
      text: word.word,
    }),
    tip: cleanProse(word.tip ?? "") || null,
  }));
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
        text: cleanText(item.template).replace(BLANK, cleanText(item.answer)),
      }),
      template: cleanText(item.template),
    }))
    .filter((item) => item.answer && item.feedback && item.template.split(BLANK).length === 2);
}

function cleanMoments({ moments = [] }: LanguageLessonContent): LanguageLessonContent["moments"] {
  return moments
    .map((item) => ({
      ...item,
      ...cleanAlsoRight(item),
      answer: cleanText(item.answer),
      feedback: cleanProse(item.feedback),
      moment: cleanPlainLine(item.moment),
    }))
    .filter((item) => item.answer && item.feedback && item.moment);
}

function cleanPassage({ passage }: LanguageLessonContent): LanguageLessonContent["passage"] {
  if (!passage) {
    return null;
  }

  const answer = cleanText(passage.answer);

  const cleaned = {
    answer,
    distractors: sanitizeDistractors({
      distractors: passage.distractors.map((value) => repairPlainText(value)),
      input: answer,
      shape: "any",
    }),
    feedback: cleanProse(passage.feedback),
    question: cleanText(passage.question),
    text: cleanText(passage.text),
    translation: cleanText(passage.translation),
  };

  return cleaned.distractors.length > 0 && Object.values(cleaned).every((value) => value.length > 0)
    ? cleaned
    : null;
}

function cleanWriting({ writing }: LanguageLessonContent): LanguageLessonContent["writing"] {
  if (!writing) {
    return null;
  }

  const answers = uniqueBy(
    writing.answers.map(cleanText).filter((answer) => normalizeDistractorKey(answer)),
    (answer) => normalizeDistractorKey(answer),
  );

  return {
    answers,
    keyPoints: writing.keyPoints.map(cleanProse).filter(Boolean),
    prompt: cleanText(writing.prompt),
    romanization: cleanOptional(writing.romanization ?? null),
  };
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

type WrittenTipStep = LanguageLessonContent["tip"]["steps"][number];

export function cleanLanguageTip({
  tip,
  sameLanguage,
  targetLanguage,
}: {
  tip: LanguageLessonContent["tip"];
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent["tip"] {
  const steps = tip.steps.map((step): WrittenTipStep => {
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

const RECAP_PHRASE_DASH = /^(?<phrase>["'`“‘„«»「『][^—]*["'`”’“»«」』])\s*—\s*(?=[^—]*$)/u;

/**
 * A recap line is a quoted phrase and what it means, so a dash between them becomes a colon. The
 * comma that replaces other em dashes would split the phrase from its verb: “Is that right?”, asks…
 */
function cleanRecapLine(line: string): string {
  return cleanProse(line).replace(RECAP_PHRASE_DASH, "$<phrase>: ");
}

export function cleanLanguageLesson(input: CleanLessonInput): LanguageLessonContent {
  const { content, sameLanguage, targetLanguage } = input;

  return {
    ...cleanLanguageActivities(content, targetLanguage),
    description: cleanPlainLine(content.description),
    moments: cleanMoments(content),
    names: (content.names ?? []).map((name) => cleanText(name)).filter(Boolean),
    passage: cleanPassage(content),
    practice: cleanPractice(input),
    sentences: cleanSentences(input),
    summary: content.summary.map(cleanRecapLine).filter(Boolean),
    tip: cleanLanguageTip({ sameLanguage, targetLanguage, tip: content.tip }),
    words: cleanWords(input),
    writing: cleanWriting(content),
  };
}
