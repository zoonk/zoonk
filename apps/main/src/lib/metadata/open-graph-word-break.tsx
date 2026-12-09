import { getContentLocale } from "@zoonk/utils/locale";
import { type ReactNode } from "react";

/** Kanji, katakana (with its long-vowel mark), Latin letters and digits: what a phrase's head is written in. */
const STARTS_CONTENT = /^[\p{Script=Han}\p{Script=Katakana}ー\p{Script=Latin}\p{N}]/u;
const ENDS_CONTENT = /[\p{Script=Han}\p{Script=Katakana}ー\p{Script=Latin}\p{N}]$/u;
const ENDS_CLAUSE = /[、。！？]$/u;

/**
 * Satori breaks Korean and Japanese inside words and has no `auto-phrase`. Korean wraps at the
 * spaces between its words; Japanese is drawn by `getOpenGraphText` as phrases that never break.
 */
export function getOpenGraphWordBreak(language: string): "keep-all" | "normal" {
  return getContentLocale(language) === "ko" ? "keep-all" : "normal";
}

/** Particles that end a phrase: the word after one starts the next, even in kana (学習計画が|できる). */
const PARTICLES = new Set([
  "が",
  "の",
  "を",
  "に",
  "は",
  "で",
  "と",
  "も",
  "へ",
  "や",
  "から",
  "まで",
  "より",
]);

type Segment = { isWordLike?: boolean; segment: string };

/**
 * A Japanese phrase starts after a particle or a comma, or where a word in kanji or katakana
 * follows kana, so a particle stays with the word before it and a compound such as 専属チューター
 * stays whole.
 */
function startsPhrase(previous: Segment, { isWordLike, segment }: Segment): boolean {
  if (!isWordLike) {
    return false;
  }

  return (
    PARTICLES.has(previous.segment) ||
    ENDS_CLAUSE.test(previous.segment) ||
    (STARTS_CONTENT.test(segment) && !ENDS_CONTENT.test(previous.segment))
  );
}

function getJapanesePhrases(text: string): string[] {
  const segments: Segment[] = [...new Intl.Segmenter("ja", { granularity: "word" }).segment(text)];

  const phrases: string[] = [];

  segments.forEach((current, index) => {
    const previous = segments[index - 1];

    if (previous && !startsPhrase(previous, current)) {
      phrases[phrases.length - 1] += current.segment;
    } else {
      phrases.push(current.segment);
    }
  });

  return phrases;
}

/** The pieces a line can't break inside: Japanese phrases, and every other language's words. */
export function getOpenGraphPieces({ language, text }: { language: string; text: string }) {
  if (getContentLocale(language) === "ja") {
    return getJapanesePhrases(text);
  }

  return Array.from(
    new Intl.Segmenter(language, { granularity: "word" }).segment(text),
    ({ segment }) => segment,
  );
}

/**
 * A share card's words. Satori ignores break hints inside Japanese, so each phrase is its own
 * unbreakable box, and the element holding them wraps (`flexWrap: "wrap"`) between them.
 */
export function getOpenGraphText({
  language,
  text,
}: {
  language: string;
  text: string;
}): ReactNode {
  if (getContentLocale(language) !== "ja") {
    return text;
  }

  return getJapanesePhrases(text).map((phrase, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- A phrase can repeat, and the order never changes.
    <span key={index} style={{ whiteSpace: "nowrap" }}>
      {phrase}
    </span>
  ));
}
