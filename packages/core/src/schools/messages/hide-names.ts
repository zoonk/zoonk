import { type WordsOf, replacePhones } from "./find-phones";

/** Scripts that write no spaces, where a name is found inside a sentence instead of between two. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** A name this long is found however it was typed. A shorter one only as the school has it: "Li", and not "li". */
const FOUND_IN_ANY_CASE = 3;
/**
 * What stands between a person's names and nobody is called by. Written small beside a name, as the school has it,
 * it's half the families of a class and in every other sentence of theirs.
 */
const PARTICLES = new Set(
  "al bin bint da das de del della den der des di do dos du el ibn la las le los ten ter van von zu".split(
    " ",
  ),
);

const PLACEHOLDER = /⟦(?<index>\d+)⟧/gu;
/** "Ana Clara dos Santos" is one person, though each word of it is hidden alone. */
const WHOLE_NAME = new RegExp(
  String.raw`⟦\d+⟧(?:[\s-]+(?:(?:${[...PARTICLES].join("|")})\s+)?⟦\d+⟧)*`,
  "giu",
);
/** An address names someone too, and so does a phone. */
const ADDRESSES = /[^\s@]+@[^\s@]+\.[^\s@]+/gu;
/** What people write before a teacher's name, so "mr baker" is one and "a baker" isn't. */
const TITLES =
  "coach|director|directora|diretor|diretora|dona|dr|dra|frau|herr|madame|maestra|maestro|miss|mme|monsieur|mr|mrs|ms|mx|principal|prof|profa|profe|professor|professora|señor|señora|signor|signora|sr|sra|srta|teacher|tia|tio";
/** Without accents apart, as the text is looked through. */
const TITLES_PATTERN = TITLES.normalize("NFD");
/** The same in scripts that write it after the name. */
const TITLES_AFTER = "先生|老师|老師|さん";

function escape(text: string): string {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/** "Joao" finds "João" and the other way round, as people write on a phone. */
function toPattern(word: string): string {
  const plain = word.normalize("NFD").replaceAll(/\p{Diacritic}/gu, "");

  return Array.from(plain, (letter) =>
    letter === " " ? String.raw`\s+` : String.raw`${escape(letter)}\p{M}*`,
  ).join("");
}

const isSpaced = (word: string) => !NO_SPACES.test(word);

const isShort = (word: string) =>
  isSpaced(word) && word.normalize("NFC").length < FOUND_IN_ANY_CASE;

const byLength = (words: Iterable<string>) =>
  [...new Set(words)].toSorted((a, b) => b.length - a.length);

/** A name that's a word too, such as Ms. Green's: hers right after a title, in any case. */
function toTitled(words: readonly string[]): string[] {
  const spaced = words.filter((word) => isSpaced(word)).map((word) => toPattern(word));
  const joined = words.filter((word) => !isSpaced(word)).map((word) => toPattern(word));
  const title = String.raw`(?<=(?<![\p{L}\p{M}])(?:${TITLES_PATTERN})\.?\s)`;

  return [
    ...(spaced.length > 0
      ? [String.raw`${title}(?:${spaced.join("|")})(?![\p{L}\p{M}\p{N}])`]
      : []),
    ...(joined.length > 0 ? [`(?:${joined.join("|")})(?=${TITLES_AFTER})`] : []),
  ];
}

/** Whole words only, so "Omar" isn't found in "Omaro". */
function toSpaced(words: readonly string[]): string[] {
  const patterns = words.map((word) => toPattern(word)).join("|");
  return patterns ? [String.raw`(?<![\p{L}\p{M}\p{N}⟦])(?:${patterns})(?![\p{L}\p{M}\p{N}])`] : [];
}

/** The words a person is called by: "Maria Eduarda dos Santos" is three of them, without the "dos". */
export function toNameWords(names: readonly (string | null)[]): string[] {
  return names.flatMap((name) => {
    const words = (name ?? "").split(/[\s'’-]+/u).filter(Boolean);

    return words.filter((word) => {
      const isInitial = word.length === 1 && !NO_SPACES.test(word);
      return !isInitial && !(words.length > 1 && PARTICLES.has(word));
    });
  });
}

export type HiddenText = {
  /** What each placeholder stood for. */
  names: string[];
  text: string;
};

/**
 * Takes every name of the school's people out of what somebody wrote, with their phones and addresses, before
 * a model translates or reads it. "Will" may be a word and not a boy: hiding it costs a word, and showing it
 * would send a child's name out of the school. `alsoWords` are names taken for one only where they're written
 * as one, for people a text is seldom about, and `afterTitles` only after a title: "tia Ana", and never "grace".
 */
export function hideNames(
  text: string,
  words: Iterable<string>,
  {
    afterTitles = [],
    alsoWords = [],
    of = "message",
  }: { afterTitles?: readonly string[]; alsoWords?: readonly string[]; of?: WordsOf } = {},
): HiddenText {
  const known = byLength(words);
  const names: string[] = [];

  const hide = (name: string) => {
    const index = names.indexOf(name);
    return `⟦${index === -1 ? names.push(name) - 1 : index}⟧`;
  };

  const withoutAddresses = replacePhones({
    hide,
    of,
    text: text.replaceAll(/[⟦⟧]/gu, "").replaceAll(ADDRESSES, (address) => hide(address)),
  });

  const written = byLength(alsoWords).filter((word) => isSpaced(word));

  const inAnyCase = [
    ...toSpaced(known.filter((word) => isSpaced(word) && !isShort(word))),
    ...known.filter((word) => !isSpaced(word)).map((word) => toPattern(word)),
    ...toTitled(byLength([...alsoWords, ...afterTitles])),
  ];

  const asWritten = toSpaced([...known.filter((word) => isShort(word)), ...written]);

  const hidden = [
    { flags: "giu", parts: inAnyCase },
    { flags: "gu", parts: asWritten },
  ].reduce(
    (left, { flags, parts }) =>
      parts.length === 0
        ? left
        : left.replaceAll(new RegExp(parts.join("|"), flags), (name) =>
            hide(name.normalize("NFC")),
          ),
    withoutAddresses.normalize("NFD"),
  );

  return { names, text: hidden.normalize("NFC") };
}

/** Which of these a text uses, found the way they'd be taken out of it. */
export function listNamesIn(text: string, words: readonly string[]): Set<string> {
  // Accents typed apart are put together on the way, which alone would look like a name was found.
  const plain = text.normalize("NFC");
  const without = hideNames(plain, []).text;

  // Most use nobody's, and then one look is enough for a whole school's.
  if (hideNames(plain, words).text === without) {
    return new Set();
  }

  return new Set(words.filter((word) => hideNames(plain, [word]).text !== without));
}

/** Puts the names back where a translation moved them. Null when it lost one or made one up. */
export function showNames(text: string, { names, text: hidden }: HiddenText): string | null {
  const toCounts = (value: string) =>
    [...value.matchAll(PLACEHOLDER)].map(({ groups }) => groups?.index ?? "");

  const [asked, given] = [new Set(toCounts(hidden)), new Set(toCounts(text))];
  const isWhole = asked.size === given.size && [...asked].every((index) => given.has(index));

  return isWhole
    ? text.replaceAll(PLACEHOLDER, (_, index: string) => names[Number(index)] ?? "")
    : null;
}

/** The names back in words that use some of the marks. Null when they use one that was never there. */
export function showSomeNames(text: string, names: readonly string[]): string | null {
  const used = [...text.matchAll(PLACEHOLDER)].map(({ groups }) => Number(groups?.index));

  return used.every((index) => index < names.length)
    ? text.replaceAll(PLACEHOLDER, (_, index: string) => names[Number(index)] ?? "")
    : null;
}

/** For a voice of ours: `say` turns the words of each name into what's said instead. */
export function sayNames({ names, text }: HiddenText, say: (words: string[]) => string): string {
  return text.replaceAll(WHOLE_NAME, (name) =>
    say([...name.matchAll(PLACEHOLDER)].map(({ groups }) => names[Number(groups?.index)] ?? "")),
  );
}
