import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { isWrittenInLatin } from "@zoonk/utils/languages";
import { segmentWords, trimPunctuation } from "@zoonk/utils/string";

export type RomanizedLine = { line: string; romanization: string | null };

function splitRomanization(romanization: string): string[] {
  return romanization.split(/\s+/u).filter((word) => trimPunctuation(word));
}

/** Each word of a line with its own romanization, or null when the two don't have the same words. */
function alignLine({ line, romanization }: RomanizedLine): [string, string][] | null {
  const words = segmentWords(line).filter((word) => trimPunctuation(word));
  const read = romanization ? splitRomanization(romanization) : [];

  return words.length === read.length
    ? words.map((word, index) => [trimPunctuation(word), trimPunctuation(read[index] ?? "")])
    : null;
}

type RomanizedContent = Pick<
  LanguageLessonContent,
  "answer" | "conversation" | "practice" | "secondConversation" | "sentences" | "words"
>;

/** The lines a learner builds from tiles or fills in, and the words that turn up among their tiles. */
function listTileLines(content: RomanizedContent): RomanizedLine[] {
  const lines = [
    ...content.words.map(({ romanization, word }) => ({ line: word, romanization })),
    ...content.sentences.map(({ romanization, sentence }) => ({ line: sentence, romanization })),
    ...[content.answer, content.conversation, content.secondConversation]
      .flatMap((chat) => chat?.turns ?? [])
      .map(({ reply }) => ({ line: reply.sentence, romanization: reply.romanization })),
    ...content.practice.map(({ answer, romanization, template }) => ({
      line: template.replace("[BLANK]", answer),
      romanization: romanization ?? null,
    })),
  ];

  return lines.filter(({ line }) => !isWrittenInLatin(line));
}

export function listUnalignedLines(content: RomanizedContent): RomanizedLine[] {
  return listTileLines(content).filter((line) => !alignLine(line));
}

/** How each word of the lesson's lines is read, by the word as a tile shows it. */
export function readTileRomanizations(content: RomanizedContent): Map<string, string> {
  return new Map(listTileLines(content).flatMap((line) => alignLine(line) ?? []));
}
