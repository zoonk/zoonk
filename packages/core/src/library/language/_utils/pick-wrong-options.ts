import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { segmentLearnerWords, segmentWords, trimPunctuation } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { type ChapterForms } from "./shown-forms";

const BLANK = "[BLANK]";
const MAX_WRONG_OPTIONS = 3;
const MAX_EXTRA_TILES = 3;
const MIN_SHARED_STEM = 4;
const MIN_STEM = 2;

type Conversation = LanguageLessonActivities["conversation"];
type Texts = readonly string[];

function toKeys(texts: Texts): Set<string> {
  return new Set(texts.map((text) => normalizeDistractorKey(text)));
}

function toTiles(text: string): string[] {
  return segmentWords(text)
    .map((word) => trimPunctuation(word))
    .filter(Boolean);
}

function toLearnerTiles(text: string): string[] {
  return segmentLearnerWords(text.replaceAll(/\([^)]*\)/gu, " "))
    .map((word) => trimPunctuation(word))
    .filter(Boolean);
}

/** Two forms of one word ("heiße" and "heißen"), which a beginner can't be asked to tell apart. */
function isSameStem(one: string, other: string): boolean {
  const [short = "", long = ""] = [one, other]
    .map((word) => normalizeDistractorKey(word))
    .toSorted((first, second) => first.length - second.length);

  const stem = Math.min(short.length, MIN_SHARED_STEM);
  return stem >= MIN_STEM && long.startsWith(short.slice(0, stem));
}

/** Starts each screen's search at another shown word, so its extra tiles aren't the same every time. */
function startAt<TItem>(items: readonly TItem[], index: number): TItem[] {
  const start = items.length > 0 ? index % items.length : 0;
  return [...items.slice(start), ...items.slice(0, start)];
}

function pickTiles({
  alsoRight = [],
  answer,
  candidates,
  names,
  split = toTiles,
}: {
  alsoRight?: Texts;
  answer: string;
  candidates: Texts;
  names: Texts;
  split?: (text: string) => string[];
}): string[] {
  const words = split(answer);
  const leftOut = toKeys([...alsoRight.flatMap((text) => split(text)), ...names]);

  return uniqueBy(candidates, (tile) => normalizeDistractorKey(tile))
    .filter(
      (tile) =>
        !leftOut.has(normalizeDistractorKey(tile)) && !words.some((word) => isSameStem(word, tile)),
    )
    .slice(0, MAX_EXTRA_TILES);
}

function pickPhrases({
  alsoRight = [],
  answer,
  candidates,
}: {
  alsoRight?: Texts;
  answer: string;
  candidates: Texts;
}): string[] {
  const leftOut = toKeys([...alsoRight, answer]);

  return uniqueBy(candidates, (phrase) => normalizeDistractorKey(phrase))
    .filter((phrase) => !leftOut.has(normalizeDistractorKey(phrase)))
    .slice(0, MAX_WRONG_OPTIONS);
}

/**
 * A blank's wrong options are the other forms its tip marks, then the lesson's other phrases, as
 * long as the answer is, and never one that makes a sentence the lesson shows as right.
 */
function pickBlankOptions({
  content,
  item,
  phrases,
}: {
  content: LanguageLessonContent;
  item: LanguageLessonContent["practice"][number];
  phrases: Texts;
}): string[] {
  const { length } = toTiles(item.answer);
  const marks = content.tip.steps.flatMap((step) => step.marks);
  const answers = content.practice.map(({ answer }) => answer);
  const pieces = length === 1 ? [...marks, ...phrases].flatMap((text) => toTiles(text)) : [];

  const right = [
    ...content.sentences.map(({ sentence }) => sentence),
    ...content.tip.steps.map(({ sentence }) => sentence),
  ];

  const candidates = [...answers, ...marks, ...phrases, ...pieces].filter(
    (text) =>
      toTiles(text).length === length &&
      !right.some((line) => isSameText(line, item.template.replace(BLANK, text))),
  );

  return pickPhrases({ ...item, candidates });
}

type ShownWords = { names: Texts; tiles: Texts };

function pickReplies({
  conversation,
  shown: { names, tiles },
}: {
  conversation: Conversation;
  shown: ShownWords;
}): Conversation {
  return (
    conversation && {
      ...conversation,
      turns: conversation.turns.map((turn, index) => ({
        ...turn,
        reply: {
          ...turn.reply,
          distractors: pickTiles({
            alsoRight: turn.reply.alsoRight,
            answer: turn.reply.sentence,
            candidates: startAt(tiles, index),
            names,
          }),
        },
      })),
    }
  );
}

function listTiles({ lines, words }: { lines: Texts; words: Texts }): string[] {
  return uniqueBy(
    [...words, ...lines].flatMap((text) => toTiles(text)),
    (tile) => normalizeDistractorKey(tile),
  );
}

/** A published lesson's new conversation takes its extra tiles from what the lesson shows. */
export function withPickedReplies({
  conversation,
  lines,
  words,
}: {
  conversation: Conversation;
  lines: Texts;
  words: Texts;
}): Conversation {
  return pickReplies({ conversation, shown: { names: [], tiles: listTiles({ lines, words }) } });
}

/**
 * Every wrong option and extra tile of a beginner's lesson, picked from the words it and its chapter
 * have shown, so nothing on a screen is a word they never met. A screen has fewer when fewer fit.
 */
export function withPickedOptions({
  chapterLines = [],
  chapterWords = [],
  content,
}: ChapterForms & { content: LanguageLessonContent }): LanguageLessonContent {
  const names = content.names ?? [];
  const phrases = content.words.map(({ word }) => word);

  const tiles = listTiles({
    lines: [...content.sentences.map(({ sentence }) => sentence), ...chapterLines],
    words: [...phrases, ...chapterWords],
  });

  const meanings = [...content.sentences, ...content.words].flatMap(({ translation }) =>
    toLearnerTiles(translation),
  );

  return {
    ...content,
    conversation: pickReplies({ conversation: content.conversation, shown: { names, tiles } }),
    moments: content.moments?.map((moment) => ({
      ...moment,
      distractors: pickPhrases({ ...moment, candidates: [...phrases, ...chapterWords] }),
    })),
    practice: content.practice.map((item) => ({
      ...item,
      distractors: pickBlankOptions({ content, item, phrases: [...phrases, ...chapterWords] }),
    })),
    sentences: content.sentences.map((sentence, index) => ({
      ...sentence,
      distractors: pickTiles({
        alsoRight: sentence.alsoRight,
        answer: sentence.sentence,
        candidates: startAt(tiles, index),
        names,
      }),
      translationDistractors: pickTiles({
        answer: sentence.translation,
        candidates: startAt(meanings, index),
        names,
        split: toLearnerTiles,
      }),
    })),
    words: content.words.map((word, index) => ({
      ...word,
      distractors: pickPhrases({
        alsoRight: word.alsoRight,
        answer: word.word,
        candidates: [...startAt(phrases, index), ...chapterWords],
      }),
    })),
  };
}
