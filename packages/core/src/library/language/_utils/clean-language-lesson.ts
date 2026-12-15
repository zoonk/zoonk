import { decodeHtmlEntities } from "@zoonk/ai/tasks/_utils/html-entities";
import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { normalizePunctuation, segmentWords } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { MAX_TIP_STEPS } from "./grammar-tip";
import { isRomanizationOf, toStoredRomanization } from "./romanization";
import { cleanMarks } from "./tip-marks";
import { readingKey } from "./word-reading";

const BLANK = "[BLANK]";

function cleanText(text: string): string {
  return normalizePunctuation(repairPlainText(text)).trim();
}

function cleanProse(text: string): string {
  return normalizePunctuation(decodeHtmlEntities(text)).trim();
}

function cleanOptional(text: string | null): string | null {
  const cleaned = text ? cleanText(text) : "";
  return cleaned || null;
}

function cleanRomanization({
  language,
  romanization,
  text,
}: {
  language: string;
  romanization: string | null;
  text: string;
}): string | null {
  const cleaned = cleanOptional(romanization);
  const written = cleaned && isRomanizationOf({ romanization: cleaned, text }) ? cleaned : null;
  return toStoredRomanization({ language, romanization: written, text });
}

function uniqueBy<TItem>(items: readonly TItem[], getKey: (item: TItem) => string): TItem[] {
  const seen = new Set<string>();

  return items.filter((item) => {
    const key = getKey(item);

    if (!key || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function toWordKeys(text: string): Set<string> {
  return new Set(segmentWords(text).map((word) => normalizeDistractorKey(word)));
}

function withoutWordsOf({ distractors, text }: { distractors: string[]; text: string }): string[] {
  const keys = toWordKeys(text);

  return sanitizeDistractors({
    distractors: distractors.map((value) => repairPlainText(value)),
    input: text,
  }).filter((distractor) => !keys.has(normalizeDistractorKey(distractor)));
}

function hasMeaning({
  sameLanguage,
  word,
}: {
  sameLanguage: boolean;
  word: LanguageLessonContent["words"][number];
}): boolean {
  return (
    Boolean(word.translation) &&
    !(sameLanguage && definitionNamesWord({ definition: word.translation, word: word.word }))
  );
}

function cleanWords({
  content,
  knownReadings,
  knownWords,
  sameLanguage,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  knownReadings?: readonly { word: string; readingKey: string }[];
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent["words"] {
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
    content.words.map((word) => ({
      ...word,
      translation: cleanText(word.translation),
      word: cleanText(word.word),
    })),
    (word) => normalizeDistractorKey(word.word),
  ).filter((word) => hasMeaning({ sameLanguage, word }) && !alreadyKnown(word));

  const lessonKeys = new Set(words.map((word) => normalizeDistractorKey(word.word)));

  return words.map((word) => ({
    ...word,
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

function cleanSentences({
  content,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  targetLanguage: string;
}): LanguageLessonContent["sentences"] {
  const sentences = content.sentences.map((sentence) => ({
    ...sentence,
    explanation: cleanProse(sentence.explanation),
    sentence: cleanText(sentence.sentence),
    translation: cleanText(sentence.translation),
  }));

  return uniqueBy(sentences, (sentence) => normalizeDistractorKey(sentence.sentence))
    .filter((sentence) => sentence.translation && sentence.explanation)
    .map((sentence) => ({
      ...sentence,
      distractors: withoutWordsOf({ distractors: sentence.distractors, text: sentence.sentence }),
      romanization: cleanRomanization({
        language: targetLanguage,
        romanization: sentence.romanization,
        text: sentence.sentence,
      }),
      speakingPrompt: cleanOptional(sentence.speakingPrompt),
      translationDistractors: withoutWordsOf({
        distractors: sentence.translationDistractors,
        text: sentence.translation,
      }),
    }));
}

function cleanPractice(content: LanguageLessonContent): LanguageLessonContent["practice"] {
  return content.practice
    .map((item) => ({
      ...item,
      answer: cleanText(item.answer),
      distractors: sanitizeDistractors({
        distractors: item.distractors.map((value) => repairPlainText(value)),
        input: cleanText(item.answer),
        shape: "any",
      }),
      feedback: cleanProse(item.feedback),
      question: cleanOptional(item.question),
      template: cleanText(item.template),
    }))
    .filter(
      (item) =>
        item.answer &&
        item.feedback &&
        item.distractors.length > 0 &&
        item.template.split(BLANK).length === 2,
    );
}

function cleanWriting(content: LanguageLessonContent): LanguageLessonContent["writing"] {
  const answers = uniqueBy(content.writing.answers.map(cleanText), (answer) =>
    normalizeDistractorKey(answer),
  );

  return {
    answers,
    keyPoints: content.writing.keyPoints.map(cleanProse).filter(Boolean),
    prompt: cleanText(content.writing.prompt),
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

function cleanDialogue(
  dialogue: LanguageLessonContent["dialogue"],
): LanguageLessonContent["dialogue"] {
  return (
    dialogue && {
      explanation: cleanProse(dialogue.explanation),
      lines: dialogue.lines.map((line) => ({
        speaker: line.speaker,
        text: cleanText(line.text),
        translation: cleanText(line.translation),
      })),
      prompt: cleanText(dialogue.prompt),
      replies: dialogue.replies.map((reply) => ({
        isBest: reply.isBest,
        text: cleanText(reply.text),
        translation: cleanText(reply.translation),
        why: cleanProse(reply.why),
      })),
      scene: cleanText(dialogue.scene),
    }
  );
}

function cleanTipLine(text: string): string {
  return cleanText(text.includes("`") ? toPlainLine(text) : text);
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
      text: cleanTipLine(step.text),
      translation: sameLanguage ? sentence : cleanText(step.translation),
    };
  });

  const firstMistake = steps.findIndex((step) => step.mistake);

  return {
    steps: steps
      .map((step, index) => (index === firstMistake ? step : { ...step, mistake: null }))
      .filter((step) => step.text && step.sentence && step.translation)
      .slice(0, MAX_TIP_STEPS),
    title: cleanTipLine(tip.title),
  };
}

export function cleanLanguageActivities(
  activities: LanguageLessonActivities,
): LanguageLessonActivities {
  return {
    dialogue: cleanDialogue(activities.dialogue),
    patternTable: cleanPatternTable(activities.patternTable),
  };
}

export function cleanLanguageLesson({
  content,
  knownReadings,
  knownWords,
  sameLanguage,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  knownReadings?: readonly { word: string; readingKey: string }[];
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent {
  return {
    ...cleanLanguageActivities(content),
    practice: cleanPractice(content),
    sentences: cleanSentences({ content, targetLanguage }),
    summary: content.summary.map(cleanProse).filter(Boolean),
    tip: cleanLanguageTip({ sameLanguage, targetLanguage, tip: content.tip }),
    words: cleanWords({ content, knownReadings, knownWords, sameLanguage, targetLanguage }),
    writing: cleanWriting(content),
  };
}
