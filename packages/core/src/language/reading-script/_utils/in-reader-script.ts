import { type ReadingScript, getStoredScript, inReadingScript } from "@zoonk/utils/reading-script";
import { isRomanizationOf } from "../../../library/language/_utils/romanization";

export type Reader = {
  /** The language the read's stored text is written in, such as a lesson's `targetLanguage`. */
  language: string | null;
  script: ReadingScript | null;
  /**
   * Values the learner typed or said, kept as they wrote them: their keys, or a test of a key in
   * the object holding it.
   */
  learnerText?: LearnerText;
};

export type LearnerText =
  | readonly string[]
  | ((key: string, holder: Readonly<Record<string, unknown>>) => boolean);

type Walk = {
  convert: (text: string) => string;
  isLearnerText: (key: string, holder: Readonly<Record<string, unknown>>) => boolean;
};

const KEPT_KEY = /^(?:id|url|slug)$|(?:Id|Ids|Url|Urls)$/u;

function toLearnerTextTest(learnerText: LearnerText): Walk["isLearnerText"] {
  if (typeof learnerText === "function") {
    return learnerText;
  }

  const keys = new Set(learnerText);
  return (key) => keys.has(key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** An alphabet screen's glyphs are what it teaches, so it reads as stored for everyone. */
function isAlphabetStep(value: Record<string, unknown>): boolean {
  return value.kind === "alphabet";
}

/** A grammar tip step's sentence, which it stores cut into `parts` at its marks. */
function joinParts(parts: unknown): string | null {
  if (!Array.isArray(parts)) {
    return null;
  }

  const texts = parts.flatMap((part) =>
    isPlainObject(part) && typeof part.text === "string" ? [part.text] : [],
  );

  return texts.length === parts.length ? texts.join("") : null;
}

/**
 * The texts beside a romanization that conversion rewrote, which are the language's text: a
 * translation beside it is in the learner's language, which never converts.
 */
function getConvertedTexts({
  converted,
  original,
}: {
  converted: Record<string, unknown>;
  original: Record<string, unknown>;
}): string[] {
  const sentence = joinParts(converted.parts);

  return [
    ...Object.entries(converted).flatMap(([key, text]) =>
      typeof text === "string" && text !== original[key] ? [text] : [],
    ),
    ...(sentence !== null && sentence !== joinParts(original.parts) ? [sentence] : []),
  ];
}

/** A romanization stays only while the text it spells still needs one. */
function keepsRomanization(texts: readonly string[], romanization: string): boolean {
  return texts.length === 0 || texts.some((text) => isRomanizationOf({ romanization, text }));
}

function withoutReadRomanizations(
  romanizations: Record<string, unknown>,
  walk: Walk,
): Record<string, unknown> | null {
  const kept = Object.entries(romanizations).filter(
    ([text, romanization]) =>
      typeof romanization === "string" &&
      isRomanizationOf({ romanization, text: walk.convert(text) }),
  );

  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

function withRomanizations({
  converted,
  original,
  walk,
}: {
  converted: Record<string, unknown>;
  original: Record<string, unknown>;
  walk: Walk;
}): Record<string, unknown> {
  const { romanization, romanizations } = converted;
  const { romanization: _read, ...rest } = converted;
  const texts = getConvertedTexts({ converted, original });
  const drops = typeof romanization === "string" && !keepsRomanization(texts, romanization);

  return {
    ...(drops ? rest : converted),
    // A grammar tip step's romanization is optional, never null, so one it no longer needs goes.
    ...(drops && !("parts" in converted) && { romanization: null }),
    ...(isPlainObject(romanizations) && {
      romanizations: withoutReadRomanizations(romanizations, walk),
    }),
  };
}

function convertEntry({
  entry: [key, value],
  holder,
  walk,
}: {
  entry: [string, unknown];
  holder: Record<string, unknown>;
  walk: Walk;
}): [string, unknown] {
  const kept = KEPT_KEY.test(key) || walk.isLearnerText(key, holder);
  return [key, kept ? value : convertValue(value, walk)];
}

function convertObject(value: Record<string, unknown>, walk: Walk): Record<string, unknown> {
  if (isAlphabetStep(value)) {
    return value;
  }

  const converted = Object.fromEntries(
    Object.entries(value).map((entry) => convertEntry({ entry, holder: value, walk })),
  );

  return withRomanizations({ converted, original: value, walk });
}

function convertValue(value: unknown, walk: Walk): unknown {
  if (typeof value === "string") {
    return walk.convert(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => convertValue(item, walk));
  }

  return isPlainObject(value) ? convertObject(value, walk) : value;
}

/** Whether `reader` reads `language` in a script other than the one it's stored in. */
function convertsFor(reader: Pick<Reader, "language" | "script">): boolean {
  const stored = reader.language ? getStoredScript(reader.language) : null;
  return stored !== null && reader.script !== null && reader.script !== stored;
}

/**
 * A read's result as one learner reads it: every stored text of the language is written in their
 * script, and a romanization that now repeats its text is dropped. Ids, links, alphabet screens
 * and what the learner typed or said keep their letters. Only per-learner reads convert, so shared
 * caches hold the stored script. No language a learner studies in is read in two scripts (a
 * `reading-script` test holds that), so the learner's own language never converts.
 */
export function inReaderScript<T>(value: T, reader: Reader): T {
  const { language, learnerText = [], script } = reader;

  if (!language || !convertsFor(reader)) {
    return value;
  }

  const walk: Walk = {
    convert: (text) => inReadingScript({ language, script, text }),
    isLearnerText: toLearnerTextTest(learnerText),
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the walk keeps every value's shape and only rewrites strings.
  return convertValue(value, walk) as T;
}
