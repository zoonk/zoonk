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
  capitalizeFirst,
  segmentLearnerWords,
  segmentWords,
  trimPunctuation,
} from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { listChatLines } from "./language-lesson-activities";
import { type LessonScreen, orderLessonScreens } from "./lesson-order";
import { type ChapterForms, listNames } from "./shown-forms";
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

/** A name and its ending ("さくらです") are one tile too: the ending alone is a word nobody taught. */
const NAME_AND_ENDING = 2;

function toLineTiles(line: string): string[] {
  const tiles = toTiles(line);
  return tiles.length <= NAME_AND_ENDING ? toWordTiles(line) : tiles;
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
  const leftOut = toKeys([...words, ...alsoRight.flatMap((text) => split(text)), ...names]);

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

  // A blank that opens the sentence has a capital, which would point at the answer on its own.
  const opens = item.template.startsWith(BLANK);

  return pickPhrases({ ...item, candidates }).map((text) => (opens ? capitalizeFirst(text) : text));
}

function pickReplies({
  conversation,
  names = [],
  tilesFor,
}: {
  conversation: Conversation;
  names?: Texts;
  tilesFor: (reply: string) => Texts;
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
            candidates: startAt(tilesFor(turn.reply.sentence), index),
            names,
          }),
        },
      })),
    }
  );
}

function listTiles({ lines, words }: { lines: Texts; words: Texts }): string[] {
  return uniqueBy(
    [...words.flatMap((word) => toWordTiles(word)), ...lines.flatMap((line) => toLineTiles(line))],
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
  const tiles = listTiles({ lines, words });
  return pickReplies({ conversation, tilesFor: () => tiles });
}

/** The screens before the first one that shows this line's tiles, or all of them when none does. */
function listScreensBefore({
  kinds,
  line,
  screens,
}: {
  kinds: readonly LessonScreen["kind"][];
  line: string;
  screens: readonly LessonScreen[];
}): readonly LessonScreen[] {
  const at = screens.findIndex(
    (screen) =>
      "line" in screen && kinds.includes(screen.kind) && isSameText(screen.line.sentence, line),
  );

  return at === -1 ? screens : screens.slice(0, at);
}

/**
 * Every wrong option and extra tile of a beginner's lesson, picked from what earlier screens and the
 * chapter's earlier lessons have shown, so no tile is a word they haven't met yet. A screen has fewer
 * when fewer fit.
 */
function withPickedOptions({
  content,
  place,
}: {
  content: LanguageLessonContent;
  place: ChapterForms & LanguageLessonPlace;
}): LanguageLessonContent {
  const { chapterLines = [], chapterWords = [], targetLanguage } = place;
  const names = listNames(content);
  const phrases = content.words.map(({ word }) => word);
  const chats = listChatLines({ content, targetLanguage });
  const screens = orderLessonScreens({ chats, content, place });

  // A scene is made of what earlier lessons taught, so all of it has been shown by its first screen.
  const listShown = ({ kinds, line }: { kinds: readonly LessonScreen["kind"][]; line: string }) =>
    place.scene ? screens : listScreensBefore({ kinds, line, screens });

  const tilesFor = (line: string) => {
    const before = listShown({ kinds: ["build", "reply"], line });

    return listTiles({
      lines: [
        ...before.flatMap((screen) => ("line" in screen ? [screen.line.sentence] : [])),
        ...chapterLines,
      ],
      words: [
        ...before.flatMap((screen) =>
          screen.kind === "card" ? (phrases[screen.index] ?? []) : [],
        ),
        ...chapterWords,
      ],
    });
  };

  const meaningsFor = (line: string) =>
    listShown({ kinds: ["hear"], line }).flatMap((screen) => {
      if (screen.kind === "card") {
        return toLearnerTiles(content.words[screen.index]?.translation ?? "");
      }

      return "line" in screen ? toLearnerTiles(screen.line.translation) : [];
    });

  const withTiles = (chat: Conversation) => pickReplies({ conversation: chat, names, tilesFor });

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
        candidates: startAt(tilesFor(sentence.sentence), index),
        names,
      }),
      translationDistractors: pickTiles({
        answer: sentence.translation,
        candidates: startAt(meaningsFor(sentence.sentence), index),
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
    ? withPickedOptions({ content, place })
    : content;

  return withPickedChoices({ ...place, content: picked });
}
