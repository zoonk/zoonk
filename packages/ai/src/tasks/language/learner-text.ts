import { parseInlineMarkupRanges } from "@zoonk/utils/inline-markup";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { findMath } from "@zoonk/utils/math-spans";
import { findUnrenderedText } from "@zoonk/utils/unrendered-text";
import { decodeHtmlEntities } from "../_utils/html-entities";

const PAIRED_PROSE_EMPHASIS =
  /(?<![\p{L}\p{M}\p{N}*_])(?<mark>\*{1,3}|_{1,3})(?<words>\p{L}[\p{L}\p{M}]*(?:[ ,.'’!?-]+\p{L}[\p{L}\p{M}]*)*[,.!?]?)\k<mark>(?![\p{L}\p{M}\p{N}*_])/gu;

export function stripProseEmphasis(text: string): string {
  return text.replaceAll(PAIRED_PROSE_EMPHASIS, "$<words>");
}

export function repairPlainText(text: string): string {
  const decoded = decodeHtmlEntities(text);
  return decoded.includes("`") || findMath(decoded) ? decoded : stripProseEmphasis(decoded);
}

function hasFormatting(text: string): boolean {
  return (
    text.includes("`") ||
    /\\[a-z]+\{|~~[^~]+~~/iu.test(text) ||
    Boolean(findMath(text)) ||
    parseInlineMarkupRanges(text).some(
      ({ kind, start }) => kind !== "text" && text[start] !== "«" && text[start] !== "<",
    )
  );
}

/** A tile, transcript or call label shows even the marks a lesson body can render. */
export function findPlainTextProblems(value: unknown): string[] {
  return collectJsonStrings(value).flatMap((text) => {
    const literal = text
      .replace(/^> (?=\d)/u, "")
      .replaceAll(/(?<=\d)\*(?=\d)/gu, "×")
      .replaceAll(/(?<!\S)__(?!\S)/gu, "___");

    return [
      ...findUnrenderedText({ layout: "inline", text: literal }),
      ...(hasFormatting(literal) ? [`Shows formatting in plain text: "${text}".`] : []),
    ];
  });
}

/** Lesson explanations can quote a word in code. Answers, translations and distractors are literal. */
const LESSON_PROSE = new Set(["explanation", "feedback", "keyPoints", "note", "summary", "why"]);

export function findLessonTextProblems(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => findLessonTextProblems(entry));
  }

  if (!isJsonObject(value)) {
    return findPlainTextProblems(value);
  }

  return Object.entries(value).flatMap(([key, part]) =>
    LESSON_PROSE.has(key) || (key === "tip" && typeof part === "string")
      ? collectJsonStrings(part).flatMap((text) => findUnrenderedText({ layout: "inline", text }))
      : findLessonTextProblems(part),
  );
}
