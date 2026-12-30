import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type SaidLine, type ShownWording } from "@zoonk/ai/tasks/language/language-lesson-inputs";
import {
  NO_SPACE_SCRIPT,
  joinUnspacedWords,
  segmentWords,
  stripPunctuation,
} from "@zoonk/utils/string";
import { isLetterAt } from "./grammar-tip";

/** What the chapter's earlier lessons showed, given to the writer and checked against its lines. */
export type ChapterForms = {
  chapterLines?: readonly string[];
  chapterWording?: readonly ShownWording[];
  chapterWords?: readonly string[];
  knownWords?: readonly string[];
  lastWords?: readonly string[];
  theirLines?: readonly SaidLine[];
};

export const QUESTION = /[?？؟]/u;

/** "Gut, danke. Und Ihnen?" shows three things people also say apart. */
const PHRASE_END = /(?<=[.,;!?。、，；！？؟،؛।])\s*/u;

/** Forms are compared as they're spelled: only case, punctuation and spacing are put aside. */
function normalizeForm(text: string): string {
  const spaced = text.normalize("NFC").toLowerCase().replaceAll(/[-–/]/gu, " ");
  return joinUnspacedWords(stripPunctuation(spaced).replaceAll(/\s+/gu, " ")).trim();
}

/** The phrases of a line, each as `normalizeForm` spells it: "Bye, Marko" is "bye" and "marko". */
export function splitPhrases(line: string): string[] {
  return line
    .split(PHRASE_END)
    .map((phrase) => normalizeForm(phrase))
    .filter(Boolean);
}

/** Korean, Turkish or Finnish write an ending on to a name, so what follows one is read apart. */
function setNamesApart({ line, names }: { line: string; names: readonly string[] }): string {
  return names.reduce(
    (text, name) =>
      [...text.matchAll(new RegExp(name, "gu"))].reduceRight(
        (read, { index }) =>
          isWordEdge(read, index)
            ? `${read.slice(0, index)} ${read.slice(index + name.length)}`
            : read,
        text,
      ),
    line,
  );
}

/**
 * A phrase starts and ends between words: "ich" isn't in "nicht". Unspaced scripts have no such
 * edge.
 */
function isWordEdge(text: string, index: number): boolean {
  return (
    !isLetterAt(text, index - 1) ||
    !isLetterAt(text, index) ||
    NO_SPACE_SCRIPT.test(text.slice(Math.max(0, index - 1), index + 1))
  );
}

function fits({ at, line, phrase }: { at: number; line: string; phrase: string }): boolean {
  return (
    line.startsWith(phrase, at) && isWordEdge(line, at) && isWordEdge(line, at + phrase.length)
  );
}

type Cover = { missing: number; next: number; shown: boolean };

/**
 * What a line says that no shown phrase covers, laying the phrases over it so the least is left:
 * "ich heiße Ana und du" with "ich heiße" shown and Ana a name leaves "und du". It compares text,
 * so a script without spaces needs no word splitting.
 */
export function listUnshownForms({
  line,
  names,
  shown,
}: {
  line: string;
  names: readonly string[];
  shown: readonly string[];
}): string[] {
  const apart = (phrase: string) =>
    setNamesApart({
      line: normalizeForm(phrase),
      names: names.map((name) => normalizeForm(name)).filter(Boolean),
    });

  const text = apart(line);

  // Someone shown "ich bin Mia" can say it of Ben.
  const phrases = [
    ...new Set(
      shown
        .flatMap((phrase) => [phrase, ...phrase.split(PHRASE_END)])
        .flatMap((phrase) => [normalizeForm(phrase), apart(phrase).trim()]),
    ),
  ].filter(Boolean);

  const covers: Cover[] = [];

  for (let at = text.length - 1; at >= 0; at -= 1) {
    const after = (index: number) => covers[index]?.missing ?? 0;
    const cost = isLetterAt(text, at) ? 1 : 0;

    const covered = phrases
      .filter((phrase) => fits({ at, line: text, phrase }))
      .map((phrase) => ({
        missing: after(at + phrase.length),
        next: at + phrase.length,
        shown: true,
      }));

    covers[at] = [...covered, { missing: after(at + 1) + cost, next: at + 1, shown: false }].reduce(
      (best, cover) => (cover.missing < best.missing ? cover : best),
    );
  }

  let left = "";
  let at = 0;

  while (at < text.length) {
    const cover = covers[at];
    left += cover?.shown ? "\n" : (text[at] ?? "");
    at = cover?.next ?? at + 1;
  }

  return left
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** "さくらさん", the longest a name is with the ending people add to it. */
const LONGEST_UNSPACED_NAME = 7;

const HANGUL = /\p{Script=Hangul}/u;

/**
 * The first names a lesson's lines use. A name is one word, so a phrase can't pass as one, but for
 * Korean's "수아 씨", which is how a stranger is called there.
 */
export function listNames({ names }: Pick<LanguageLessonContent, "names">): string[] {
  const called = [names?.learner, names?.other]
    .filter((name) => typeof name === "string")
    .filter((name) => HANGUL.test(name))
    .map((name) => `${name} 씨`);

  const written = [names?.learner, names?.other, ...(names?.forms ?? [])]
    .flatMap((name) => name ?? [])
    .filter((name) =>
      NO_SPACE_SCRIPT.test(name)
        ? !name.includes(" ") && name.length <= LONGEST_UNSPACED_NAME
        : segmentWords(name).length === 1,
    );

  return [...written, ...called].toSorted((one, other) => other.length - one.length);
}
