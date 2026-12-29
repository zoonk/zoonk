import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import {
  NO_SPACE_SCRIPT,
  segmentLearnerWords,
  segmentWords,
  trimPunctuation,
} from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { type ChapterForms } from "./shown-forms";
import { isSameStem } from "./word-uses";

const BLANK = "[BLANK]";
const MAX_WRONG_OPTIONS = 3;
const MAX_EXTRA_TILES = 3;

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

/** A word taught in a script without spaces is one tile, as it is in the lesson's lines. */
function toWordTiles(word: string): string[] {
  return NO_SPACE_SCRIPT.test(word) && !word.includes(" ")
    ? [trimPunctuation(word)].filter(Boolean)
    : toTiles(word);
}

function toLearnerTiles(text: string): string[] {
  return segmentLearnerWords(text.replaceAll(/\([^)]*\)/gu, " "))
    .map((word) => trimPunctuation(word))
    .filter(Boolean);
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
        !leftOut.has(normalizeDistractorKey(tile)) &&
        !words.some((word) =>
          isSameStem(normalizeDistractorKey(word), normalizeDistractorKey(tile)),
        ),
    )
    .slice(0, MAX_EXTRA_TILES);
}

function isPartOf(phrase: string, whole: string): boolean {
  const [part, line] = [phrase, whole].map((text) => ` ${normalizeDistractorKey(text)} `);
  return Boolean(part && line?.includes(part));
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
  const marks = content.tip?.steps.flatMap((step) => step.marks) ?? [];
  const answers = content.practice.map(({ answer }) => answer);
  const pieces = length === 1 ? [...marks, ...phrases].flatMap((text) => toTiles(text)) : [];

  const right = [
    ...content.sentences.map(({ sentence }) => sentence),
    ...(content.tip?.steps.map(({ sentence }) => sentence) ?? []),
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
    [...words.flatMap((word) => toWordTiles(word)), ...lines.flatMap((line) => toTiles(line))],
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
function withPickedOptions({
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

  const withTiles = (chat: Conversation) =>
    pickReplies({ conversation: chat, shown: { names, tiles } });

  return {
    ...content,
    answer: withTiles(content.answer ?? null),
    conversation: withTiles(content.conversation),
    moments: content.moments?.map((moment) => ({
      ...moment,
      // "Danke" is as right as "Danke, Ben".
      distractors: pickPhrases({
        ...moment,
        candidates: [...phrases, ...chapterWords].filter(
          (word) => !isPartOf(word, moment.answer) && !isPartOf(moment.answer, word),
        ),
      }),
    })),
    practice: content.practice.map((item) => ({
      ...item,
      distractors: pickBlankOptions({ content, item, phrases: [...phrases, ...chapterWords] }),
    })),
    secondConversation: withTiles(content.secondConversation ?? null),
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
  };
}

/** The wrong choices beside a word, where a question asks for it: the lesson's other words, then its chapter's. */
function withPickedChoices({
  chapterWords = [],
  content,
}: ChapterForms & { content: LanguageLessonContent }): LanguageLessonContent {
  const phrases = content.words.map(({ word }) => word);

  return {
    ...content,
    words: content.words.map((word, index) => ({
      ...word,
      distractors: pickPhrases({
        answer: word.word,
        candidates: [...startAt(phrases, index), ...chapterWords],
      }),
    })),
  };
}

/** Every wrong option code picks at a lesson's stage: above a beginner's, only the ones beside a word. */
export function withWrongOptions({
  content,
  place,
}: {
  content: LanguageLessonContent;
  place: ChapterForms & LanguageLessonPlace;
}): LanguageLessonContent {
  const picked = readStageRules(place).picksWrongOptions
    ? withPickedOptions({ ...place, content })
    : content;

  return withPickedChoices({ ...place, content: picked });
}
