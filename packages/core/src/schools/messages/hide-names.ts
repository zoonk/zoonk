/** Scripts that write no spaces, where a name is found inside a sentence instead of between two. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** "de" and "da" are half the families of a class and in every other sentence. */
const SHORTEST_NAME = 3;
const PLACEHOLDER = /⟦(?<index>\d+)⟧/gu;
/** Addresses and phones name someone too. */
const ADDRESSES = /[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d[\d\s().-]{6,}\d/gu;

function escape(text: string): string {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/** "Joao" finds "João" and the other way round, as people write on a phone. */
function toPattern(word: string): string {
  const plain = word.normalize("NFD").replaceAll(/\p{Diacritic}/gu, "");
  return Array.from(plain, (letter) => String.raw`${escape(letter)}\p{M}*`).join("");
}

/** The words a person is called by: "Maria Eduarda dos Santos" is three of them, without the "dos". */
export function toNameWords(names: readonly (string | null)[]): string[] {
  return names.flatMap((name) =>
    (name ?? "").split(/[\s'’-]+/u).filter((word) => {
      const isLongEnough = word.length >= SHORTEST_NAME || NO_SPACES.test(word);
      // A particle is written small, and a name isn't.
      return isLongEnough && !/^\p{Ll}/u.test(word);
    }),
  );
}

export type HiddenText = {
  /** What each placeholder stood for. */
  names: string[];
  text: string;
};

/**
 * Takes every name of the school's people out of what somebody wrote, with their phones and addresses, before
 * a model translates or reads it. "Will" may be a word and not a boy: hiding it costs a word, and showing it
 * would send a child's name out of the school.
 */
export function hideNames(text: string, words: Iterable<string>): HiddenText {
  const known = [...new Set(words)].toSorted((a, b) => b.length - a.length);
  const names: string[] = [];

  const hide = (name: string) => {
    const index = names.indexOf(name);
    return `⟦${index === -1 ? names.push(name) - 1 : index}⟧`;
  };

  const withoutAddresses = text
    .replaceAll(/[⟦⟧]/gu, "")
    .replaceAll(ADDRESSES, (address) => hide(address));

  if (known.length === 0) {
    return { names, text: withoutAddresses };
  }

  const spaced = known.filter((word) => !NO_SPACES.test(word)).map((word) => toPattern(word));
  const joined = known.filter((word) => NO_SPACES.test(word)).map((word) => toPattern(word));

  const parts = [
    ...(spaced.length > 0
      ? [String.raw`(?<![\p{L}\p{M}\p{N}⟦])(?:${spaced.join("|")})(?![\p{L}\p{M}\p{N}])`]
      : []),
    ...joined,
  ];

  const hidden = withoutAddresses
    .normalize("NFD")
    .replaceAll(new RegExp(parts.join("|"), "giu"), (name) => hide(name.normalize("NFC")))
    .normalize("NFC");

  return { names, text: hidden };
}

/** Which of these a text uses, found the way they'd be taken out of it. */
export function listNamesIn(text: string, words: readonly string[]): Set<string> {
  // Accents typed apart are put together on the way, which alone would look like a name was found.
  const plain = text.normalize("NFC");
  const without = hideNames(plain, []).text;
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

/** For a voice of ours, which says "your child" instead. */
export function readNamesAs(text: string, yourChild: string): string {
  return text.replaceAll(PLACEHOLDER, yourChild);
}
