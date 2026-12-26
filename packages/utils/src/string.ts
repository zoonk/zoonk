import { editProse, findCodeFences } from "./code-fence";
import { parseInlineMarkupRanges } from "./inline-markup";
import { joinJapaneseEndings } from "./japanese-words";
import { CELL_PIPE } from "./markdown-table";

const SLUG_MAX_LENGTH = 50;
const WORD_CONNECTOR_PATTERN = /^[-'’‐‑‒–]$/u;
const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** Recomposed after, so Japanese voiced kana ("が") and Korean syllables ("한") stay whole. */
export function removeAccents(str: string): string {
  return str
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/gu, "")
    .normalize("NFC");
}

/** What someone typed as the end of a sentence ("stop my chain slipping"), standing on its own. */
export function capitalizeFirst(str: string): string {
  const [first = "", ...rest] = str;
  return first.toUpperCase() + rest.join("");
}

export function normalizeString(str: string): string {
  return removeAccents(str).toLowerCase().replaceAll(/\s+/gu, " ").trim();
}

/** Letters no accent comes off, as they're written without the keyboard that has them. */
const PLAIN_LETTERS = new Map([
  ["æ", "ae"],
  ["ð", "d"],
  ["đ", "d"],
  ["ı", "i"],
  ["ł", "l"],
  ["ø", "o"],
  ["œ", "oe"],
  ["ß", "ss"],
  ["þ", "th"],
]);

/** "lukasz" for "Łukasz". For both sides of a search, never beside a key `normalizeString` saved, which keeps the "ł". */
export function normalizeForSearch(str: string): string {
  return normalizeString(str).replaceAll(
    /[æðđıłøœßþ]/gu,
    (letter) => PLAIN_LETTERS.get(letter) ?? letter,
  );
}

/**
 * Words with only single spaces between them, to compare two spellings of one name. Source lookup
 * keys store this, so a change here loses the sources already looked up.
 */
export function toLettersAndDigits(str: string): string {
  return normalizeString(str)
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** "C", "C++" and "C#" name different languages, and "C" and "C#" different notes. */
export function spellOutSymbols(str: string): string {
  return str.replaceAll("+", " plus ").replaceAll(/(?<=[\p{L}\p{N}])#/gu, " sharp ");
}

export function toSlug(str: string): string {
  return spellOutSymbols(
    removeAccents(str.trim()).replaceAll(/(?<prefix>^|\s)\.(?=\p{L})/gu, "$<prefix>dot "),
  )
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\p{M}\s-]/gu, "")
    .replaceAll(/\s+/gu, "-")
    .replaceAll(/-+/gu, "-")
    .slice(0, SLUG_MAX_LENGTH)
    .replaceAll(/^-|-$/gu, "");
}

export function ensureLocaleSuffix(value: string, language: string): string {
  if (language === "en") {
    return value;
  }

  const suffix = `-${language}`;

  if (value.endsWith(suffix)) {
    return value;
  }

  return `${value}${suffix}`;
}

/**
 * The language `ensureLocaleSuffix` left on a slug, read past the number a taken slug gets
 * ("ingles-es-2" is "es"). English slugs carry none, and so does one a staff rename made by hand.
 */
export function getSlugLanguage(slug: string, languages: readonly string[]): string | null {
  const suffix = /-(?<language>[a-z]{2})(?:-\d+)?$/u.exec(slug)?.groups?.language;
  return suffix && languages.includes(suffix) ? suffix : null;
}

export function normalizePunctuation(text: string): string {
  return text.replaceAll(/(?<!\s)\s+(?<punctuation>[!?.,;:!?。、！？؟])/gu, "$<punctuation>");
}

const NONE_CELL_DASH = new RegExp(
  String.raw`(?<=${CELL_PIPE.source}[ \t]*)—(?=[ \t]*${CELL_PIPE.source})`,
  "gu",
);

function replaceProseEmDashes(text: string): string {
  return text
    .replaceAll(NONE_CELL_DASH, "–")
    .replaceAll(/^[ \t]*—[ \t]*/gmu, "")
    .replaceAll(/[ \t]*—[ \t]*(?=[,.;:!?)]|$)/gmu, "")
    .replaceAll(/[ \t]*—[ \t]*/gu, ", ");
}

/**
 * The app never shows em dashes in prose: one that opens a line or closes a clause before
 * punctuation goes, any other becomes a comma. A table cell that holds only a dash keeps an en dash
 * as its mark. En dashes stay: they join ranges ("B1–B2"). Code keeps every character as written.
 */
export function replaceEmDashes(text: string): string {
  return text.includes("—") ? editProse(text, replaceProseEmDashes) : text;
}

const OPEN_DASH_TAIL = /[ \t—]*$/u;

/** A last line that more backticks or tildes could still turn into a code block's opening fence. */
const OPENING_FENCE_SO_FAR = /^ {0,3}(?:`{0,2}|~{1,2})$/u;

/**
 * Where code may still be starting at the end of a text being written: a last line that may open a
 * code block, or an inline code mark nothing has closed yet.
 */
function findOpeningCode(text: string): number | null {
  const lines = text.split("\n");
  const line = lines.at(-1) ?? "";
  const lineStart = text.length - line.length;
  const block = findCodeFences(lines).at(-1);

  if (block && !block.closed) {
    return block.start === lines.length - 1 ? lineStart : null;
  }

  if (OPENING_FENCE_SO_FAR.test(line)) {
    return lineStart;
  }

  const spans = parseInlineMarkupRanges(line).filter((range) => range.kind === "code");
  const mark = line.indexOf("`", spans.at(-1)?.end ?? 0);

  return mark === -1 ? null : lineStart + mark;
}

/**
 * What later pieces can't change once dashes are replaced: a dash and the spaces around it wait for
 * what follows, and a dash in code that may still be opening waits until it's known to be code.
 */
function settledLength(text: string): number {
  const openingCode = findOpeningCode(text);
  const dash = openingCode === null ? -1 : text.indexOf("—", openingCode);
  const settled = dash === -1 ? text : text.slice(0, dash);

  return settled.length - (OPEN_DASH_TAIL.exec(settled)?.[0].length ?? 0);
}

/**
 * `push` returns what's settled of the text so far, holding back only what a later piece could
 * still change. Joined, the returned pieces read as `replaceEmDashes` reads the whole text.
 */
export function createEmDashReplacer(): { end: () => string; push: (piece: string) => string } {
  let text = "";
  let sentLength = 0;

  const send = (settled: string) => {
    const replaced = replaceEmDashes(settled);
    const piece = replaced.slice(sentLength);
    sentLength = replaced.length;
    return piece;
  };

  return {
    end: () => send(text),
    push: (piece) => {
      text += piece;
      return send(text.slice(0, settledLength(text)));
    },
  };
}

export function trimPunctuation(text: string): string {
  return text.replaceAll(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");
}

export function splitEdgePunctuation(text: string): {
  after: string;
  before: string;
  word: string;
} {
  const word = trimPunctuation(text);
  const start = word ? text.indexOf(word) : text.length;
  return { after: text.slice(start + word.length), before: text.slice(0, start), word };
}

/** Keeps combining marks: Devanagari and Thai vowel signs tell words apart ("कम", "काम"). */
export function stripPunctuation(text: string): string {
  return text.replaceAll(/[^\p{L}\p{M}\p{N}\s]/gu, "");
}

function endsWithConnector(token: string): boolean {
  const lastChar = token.at(-1);
  return lastChar !== undefined && WORD_CONNECTOR_PATTERN.test(lastChar);
}

/** Intl.Segmenter splits connector-linked runs like "gato-123" and "l'heure"; this rejoins them. */
function segmentNonSpaceText(text: string): string[] {
  const tokens: string[] = [];
  let prefix = "";

  for (const segment of wordSegmenter.segment(text)) {
    const lastToken = tokens.at(-1);

    if (segment.isWordLike) {
      if (lastToken !== undefined && endsWithConnector(lastToken)) {
        tokens[tokens.length - 1] += segment.segment;
      } else {
        tokens.push(prefix + segment.segment);
        prefix = "";
      }
    } else if (lastToken === undefined) {
      prefix += segment.segment;
    } else {
      tokens[tokens.length - 1] += segment.segment;
    }
  }

  return tokens;
}

/** What `segmentWords` split the text's words at: a space, or nothing in a script without them. */
export function wordSeparator(text: string): string {
  return normalizePunctuation(text).includes(" ") ? " " : "";
}

export function segmentWords(text: string): string[] {
  const normalizedText = normalizePunctuation(text);

  if (wordSeparator(normalizedText)) {
    return normalizedText.split(" ").filter(Boolean);
  }

  return joinJapaneseEndings(segmentNonSpaceText(normalizedText));
}

const JAPANESE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HIRAGANA = /\p{Script=Hiragana}/u;
const KATAKANA = /\p{Script=Katakana}/u;
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;
const OPENING_PUNCTUATION = /[\p{Ps}\p{Pi}]/u;
const MODIFIER_LETTER = /\p{Lm}/u;
// A time word can start a phrase without a particle. Leave attached suffixes and names whole.
const JAPANESE_TIME_PREFIX =
  /^(?!毎日新聞|毎日曜|明日香|明日葉|今日子(?!供|ども))(?:毎日|毎朝|今日|昨日|明日|先週|今週|来週)(?!(?:中|的|分|版|号|末)(?!\p{Script=Han}))[,、，]*(?=[\p{Script=Han}\p{Script=Latin}\p{N}])/u;

type PhraseScript = "hiragana" | "katakana" | "other";

/** Marks that lengthen, voice or repeat a sound ("ー", "ﾞ", "々") continue the word they follow. */
function getPhraseScript(char: string): PhraseScript | null {
  if (MODIFIER_LETTER.test(char) || !LETTER_OR_NUMBER.test(char)) {
    return null;
  }

  if (HIRAGANA.test(char)) {
    return "hiragana";
  }

  return KATAKANA.test(char) ? "katakana" : "other";
}

/**
 * A phrase starts at a kanji, katakana or Latin word and takes the kana after it, so particles and
 * endings stay on their word ("駅まで", "飲みます"); an opening bracket starts one too.
 */
function splitJapanesePhrases(text: string): string[] {
  const phrases: string[] = [];
  let previous: PhraseScript | null = null;

  for (const char of text) {
    const script = getPhraseScript(char);
    const opens = OPENING_PUNCTUATION.test(char);
    const startsWord = script !== null && script !== "hiragana" && previous !== script;

    if (phrases.length === 0 || opens || (startsWord && previous !== null)) {
      phrases.push(char);
    } else {
      phrases[phrases.length - 1] += char;
    }

    previous = opens ? null : (script ?? previous);
  }

  return phrases.flatMap((phrase) => {
    const time = JAPANESE_TIME_PREFIX.exec(phrase)?.[0];
    return time ? [time, phrase.slice(time.length)] : [phrase];
  });
}

/**
 * The words a learner arranges in their own language, one of the app's languages. Japanese, the
 * only one without spaces, splits into phrases the same way on every platform, since a dictionary
 * split cuts its words apart ("飲|み|ます"); the others split as `segmentWords` does.
 */
export function segmentLearnerWords(text: string): string[] {
  const normalizedText = normalizePunctuation(text);

  if (!JAPANESE_SCRIPT.test(normalizedText)) {
    return segmentWords(normalizedText);
  }

  return normalizedText
    .split(/\s+/u)
    .filter(Boolean)
    .flatMap((piece) => splitJapanesePhrases(piece));
}

export const NO_SPACE_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Text in a script without spaces (Japanese, Chinese, Thai) counts the words a dictionary finds. */
export function countWords(text: string): number {
  return text
    .split(/\s+/u)
    .flatMap((piece) => (NO_SPACE_SCRIPT.test(piece) ? segmentNonSpaceText(piece) : [piece]))
    .filter((word) => LETTER_OR_NUMBER.test(word)).length;
}

const QUOTE_PAIRS: Record<string, string> = { '"': '"', "'": "'", "‘": "’", "“": "”" };

const NESTED_QUOTE_PATTERN = /(?<![\p{L}\p{N}])['"‘’“”]|['"‘’“”](?![\p{L}\p{N}])/u;

export function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  const opener = trimmed[0];
  const closer = opener && QUOTE_PAIRS[opener];

  if (!closer || trimmed.length < 2 || !trimmed.endsWith(closer)) {
    return value;
  }

  const inner = trimmed.slice(1, -1);
  return NESTED_QUOTE_PATTERN.test(inner) ? value : inner.trim();
}

export function getFirstSentence(text: string, locale: string): string {
  const [first] = new Intl.Segmenter(locale, { granularity: "sentence" }).segment(text.trim());

  return first?.segment.trim() ?? "";
}

export function pickAvailableSlug({
  base,
  taken,
}: {
  base: string;
  taken: readonly string[];
}): string {
  const takenSlugs = new Set(taken);

  if (!takenSlugs.has(base)) {
    return base;
  }

  const suffix = Array.from({ length: takenSlugs.size + 1 }, (_, index) => index + 2).find(
    (candidate) => !takenSlugs.has(`${base}-${candidate}`),
  );

  return `${base}-${suffix}`;
}

/** A syllabus item's own number at the start of a topic ("3.2.3 ", "4. ", "2) "). */
export const ITEM_NUMBER = /^\s*\d+(?:\.\d+)*[.)]?\s+/u;

/** One form per inbox: case and stray spaces only, since dots and plus tags can be another inbox. */
export function normalizeEmailAddress(email: string): string {
  return email.trim().toLowerCase();
}
