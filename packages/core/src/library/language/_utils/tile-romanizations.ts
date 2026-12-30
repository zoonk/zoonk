import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { isWrittenInLatin } from "@zoonk/utils/languages";
import { NO_SPACE_SCRIPT, segmentWords, trimPunctuation } from "@zoonk/utils/string";
import { fillBlankSentence } from "../../../player/contracts/check-answer";
import { listChatTurns } from "./lesson-chats";

export type RomanizedLine = { line: string; romanization: string | null };

function splitRomanization(romanization: string): string[] {
  return romanization.split(/\s+/u).filter((word) => trimPunctuation(word));
}

export function countTiles(line: string): number {
  return segmentWords(line).length;
}

/**
 * Beginners' lines have spaces between words in every script, so one without any is a single tile.
 */
export function countBeginnerTiles(line: string): number {
  return NO_SPACE_SCRIPT.test(line) && !line.trim().includes(" ") ? 1 : countTiles(line);
}

/**
 * Each word of a line with its own romanization, or null when the two don't have the same words.
 */
export function alignLine({ line, romanization }: RomanizedLine): [string, string][] | null {
  const read = romanization ? splitRomanization(romanization) : [];
  const isOneWord = read.length === 1 && countBeginnerTiles(line) === 1;
  const words = (isOneWord ? [line] : segmentWords(line)).filter((word) => trimPunctuation(word));

  return words.length === read.length
    ? words.map((word, index) => [trimPunctuation(word), trimPunctuation(read[index] ?? "")])
    : null;
}

/**
 * The sound of each word of lines in another script, as the first line that has it writes it, by
 * the word without the marks around it.
 */
export function readWordSounds(lines: readonly RomanizedLine[]): Map<string, string> {
  return new Map(
    lines
      .filter(({ line }) => !isWrittenInLatin(line))
      .flatMap((line) => alignLine(line) ?? [])
      .toReversed(),
  );
}

type RomanizedContent = Pick<
  LanguageLessonContent,
  "answer" | "conversation" | "practice" | "secondConversation" | "sentences" | "words"
>;

/**
 * The lines a learner builds from tiles or fills in, and the words that turn up among their tiles.
 */
function listTileLines(content: RomanizedContent): RomanizedLine[] {
  const lines = [
    ...content.words.map(({ romanization, word }) => ({ line: word, romanization })),
    ...content.sentences.map(({ romanization, sentence }) => ({ line: sentence, romanization })),
    ...listChatTurns(content).map(({ reply }) => ({
      line: reply.sentence,
      romanization: reply.romanization,
    })),
    ...content.practice.map(({ answer, romanization, template }) => ({
      line: fillBlankSentence(template, [answer]),
      romanization: romanization ?? null,
    })),
  ];

  return lines.filter(({ line }) => !isWrittenInLatin(line));
}

export function listUnalignedLines(content: RomanizedContent): RomanizedLine[] {
  return listTileLines(content).filter((line) => !alignLine(line));
}

const HYPHENATED = /\p{L}+-\p{L}+-\p{L}+/u;

/** How a respelling writes a vowel or its stress, and a romanization doesn't: "nah", "ní", "WAH". */
const RESPELLED = /[aeiou]h(?![aeiouāēīōū])|[áâãéêíóôõú]|\p{Lu}{2}/u;

/**
 * "kohn-nee-chee-wah" tells an English reader how to say it, and "konnichiwa" is how it's romanized.
 * A name with its endings has hyphens too: "tanaka-san-wa".
 */
function isRespelled(romanization: string): boolean {
  return romanization
    .split(/\s+/u)
    .some((word) => HYPHENATED.test(word) && RESPELLED.test(word.normalize("NFC")));
}

/** Lines whose romanization is a card's kind of respelling, the other person's lines included. */
export function listRespelledLines(content: RomanizedContent): RomanizedLine[] {
  const theirs = [content.answer, content.conversation, content.secondConversation]
    .flatMap((chat) => chat?.turns ?? [])
    .map(({ them }) => ({ line: them.text, romanization: them.romanization }));

  return [...listTileLines(content), ...theirs].filter(
    ({ romanization }) => romanization && isRespelled(romanization),
  );
}

/** How each word of the lesson's lines is read, by the word as a tile shows it. */
export function readTileRomanizations(content: RomanizedContent): Map<string, string> {
  return new Map(listTileLines(content).flatMap((line) => alignLine(line) ?? []));
}
