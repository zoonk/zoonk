import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { NO_SPACE_SCRIPT, segmentWords } from "@zoonk/utils/string";

const SHARED_STEM = 4;
/** How much of a phrase has to be there: "make up your mind" is in "I made up my mind". */
const SHARED_PART = 0.6;

/** A noun is taught with its article, and a line may use another or none: "Kaffee, bitte". */
const ARTICLES = new Set(
  "a an the der die das den dem des ein eine einen einem einer le la les l un une el los las una uno il lo gli i o os as um uma de het een en ett et ei".split(
    " ",
  ),
);

function toKeys(text: string): string[] {
  return segmentWords(text)
    .map((part) => normalizeDistractorKey(part))
    .filter(Boolean);
}

/** Two forms of one word ("heiße" and "heißen"). */
export function isSameStem(one: string, other: string): boolean {
  const [short = "", long = ""] = [one, other].toSorted(
    (first, second) => first.length - second.length,
  );

  const stem = Math.min(short.length, SHARED_STEM);
  return stem > 1 && long.startsWith(short.slice(0, stem));
}

function withoutNames({ names, text }: { names: readonly string[]; text: string }): string {
  return names.reduce((rest, name) => rest.replaceAll(name, " "), text).trim() || text;
}

/** A beginner's Japanese line has spaces between its words, and a phrase starts or ends at one. */
function hasPhrase({ line, phrase }: { line: string; phrase: string }): boolean {
  const tokens = line.split(/\s+/u);

  if (tokens.length === 1) {
    return line.includes(phrase);
  }

  return tokens.some((token, index) => {
    const from = tokens.slice(index).join("");
    const upTo = tokens.slice(0, index + 1).join("");
    return token !== "" && (from.startsWith(phrase) || upTo.endsWith(phrase));
  });
}

/** Whether a line uses a word or phrase the lesson teaches, in whatever form it takes there. */
export function usesWord({
  line,
  names = [],
  word,
}: {
  line: string;
  /** "さくらです" is used by "ゆいです": what it teaches is what's said around a name. */
  names?: readonly string[];
  word: string;
}): boolean {
  const said = withoutNames({ names, text: line });
  const taught = withoutNames({ names, text: word });
  const phrase = normalizeDistractorKey(taught);

  if (NO_SPACE_SCRIPT.test(phrase)) {
    const whole = { line: normalizeDistractorKey(said), phrase: phrase.replaceAll(" ", "") };

    if (hasPhrase(whole) || whole.line.includes(" ")) {
      return hasPhrase(whole);
    }
  }

  const keys = toKeys(said);
  const parts = toKeys(taught);

  const words = parts.filter(
    (part, index) => parts.length === 1 || index > 0 || !ARTICLES.has(part),
  );

  const there = words.filter((part) => keys.some((key) => key === part || isSameStem(key, part)));

  return words.length > 0 && there.length / words.length >= SHARED_PART;
}
