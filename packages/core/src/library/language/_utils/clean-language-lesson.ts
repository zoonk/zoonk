import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { normalizePunctuation, segmentWords } from "@zoonk/utils/string";
import { isRomanizationOf, toStoredRomanization } from "./romanization";

const BLANK = "[BLANK]";

function cleanText(text: string): string {
  return normalizePunctuation(text).trim();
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

  return sanitizeDistractors({ distractors, input: text }).filter(
    (distractor) => !keys.has(normalizeDistractorKey(distractor)),
  );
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
  knownWords,
  sameLanguage,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent["words"] {
  const known = new Set(knownWords.map((word) => normalizeDistractorKey(word)));

  const words = uniqueBy(
    content.words.map((word) => ({
      ...word,
      translation: cleanText(word.translation),
      word: cleanText(word.word),
    })),
    (word) => normalizeDistractorKey(word.word),
  ).filter(
    (word) => hasMeaning({ sameLanguage, word }) && !known.has(normalizeDistractorKey(word.word)),
  );

  const lessonKeys = new Set(words.map((word) => normalizeDistractorKey(word.word)));

  return words.map((word) => ({
    ...word,
    distractors: sanitizeDistractors({
      distractors: word.distractors,
      input: word.word,
      shape: "any",
    }).filter((distractor) => !lessonKeys.has(normalizeDistractorKey(distractor))),
    note: cleanOptional(word.note),
    pronunciation: cleanText(word.pronunciation),
    romanization: cleanRomanization({
      language: targetLanguage,
      romanization: word.romanization,
      text: word.word,
    }),
    tip: cleanOptional(word.tip),
  }));
}

function readAsItIs(
  sentence: LanguageLessonContent["sentences"][number],
): LanguageLessonContent["sentences"][number] {
  return {
    ...sentence,
    translation: sentence.sentence,
    translationDistractors: sentence.distractors,
  };
}

function cleanSentences({
  content,
  sameLanguage,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent["sentences"] {
  const sentences = content.sentences
    .map((sentence) => (sameLanguage ? readAsItIs(sentence) : sentence))
    .map((sentence) => ({
      ...sentence,
      explanation: cleanText(sentence.explanation),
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
        distractors: item.distractors,
        input: item.answer,
        shape: "any",
      }),
      feedback: cleanText(item.feedback),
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
    keyPoints: content.writing.keyPoints.map(cleanText).filter(Boolean),
    prompt: cleanText(content.writing.prompt),
  };
}

function cleanPatternTable(
  table: LanguageLessonContent["patternTable"],
): LanguageLessonContent["patternTable"] {
  return (
    table && {
      choices: table.choices.map(cleanText),
      explanation: cleanText(table.explanation),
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
      explanation: cleanText(dialogue.explanation),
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
        why: cleanText(reply.why),
      })),
      scene: cleanText(dialogue.scene),
    }
  );
}

type WrittenTipStep = LanguageLessonContent["tip"]["steps"][number];

/**
 * A mark is the part of its sentence the app underlines, so it's written as the sentence writes it.
 * One that differs only in case takes the sentence's spelling; one that isn't in the sentence, or is
 * the whole sentence, underlines nothing useful and goes.
 */
function cleanMarks({ marks, sentence }: { marks: readonly string[]; sentence: string }) {
  const lower = sentence.toLocaleLowerCase();

  const found = marks.flatMap((mark) => {
    const cleaned = cleanText(mark);
    const start = lower.indexOf(cleaned.toLocaleLowerCase());
    const written = sentence.slice(start, start + cleaned.length);

    return cleaned && start !== -1 && !isSameKey(written, sentence) ? [written] : [];
  });

  return [...new Set(found)];
}

function isSameKey(text: string, other: string): boolean {
  return normalizeDistractorKey(text) === normalizeDistractorKey(other);
}

/** A tip is read on a phone in one glance: three steps at most, one crossed-out mistake. */
const MAX_TIP_STEPS = 3;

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
      marks: cleanMarks({ marks: step.marks, sentence }),
      mistake: mistake && !isSameKey(mistake, sentence) ? mistake : null,
      romanization: cleanRomanization({
        language: targetLanguage,
        romanization: step.romanization,
        text: sentence,
      }),
      sentence,
      text: cleanText(step.text),
      translation: sameLanguage ? sentence : cleanText(step.translation),
    };
  });

  const firstMistake = steps.findIndex((step) => step.mistake);

  return {
    steps: steps
      .map((step, index) => (index === firstMistake ? step : { ...step, mistake: null }))
      .filter((step) => step.text && step.sentence && step.translation)
      .slice(0, MAX_TIP_STEPS),
    title: cleanText(tip.title),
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
  knownWords,
  sameLanguage,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  knownWords: readonly string[];
  sameLanguage: boolean;
  targetLanguage: string;
}): LanguageLessonContent {
  return {
    ...cleanLanguageActivities(content),
    practice: cleanPractice(content),
    sentences: cleanSentences({ content, sameLanguage, targetLanguage }),
    summary: content.summary.map(cleanText).filter(Boolean),
    tip: cleanLanguageTip({ sameLanguage, targetLanguage, tip: content.tip }),
    words: cleanWords({ content, knownWords, sameLanguage, targetLanguage }),
    writing: cleanWriting(content),
  };
}
