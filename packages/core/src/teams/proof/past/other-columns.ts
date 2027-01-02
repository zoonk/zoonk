import { normalizeHeader } from "../../joining/list/column-words";

/** Whole words, and beginnings of words in the languages that write "birth" in many ways. */
const BIRTH_WORDS: ReadonlySet<string> = new Set(["bday", "birth", "dob", "geb", "nac", "nasc"]);

const BIRTH_STARTS = [
  "birth",
  "born",
  "cumple",
  "compleann",
  "dogum",
  "geboren",
  "geburt",
  "nacid",
  "nacim",
  "naiss",
  "nascid",
  "nascim",
  "nascit",
  "urodz",
];

const BIRTH_PARTS = ["生年", "誕生", "生まれ", "생년", "생일", "출생"];

const SIGNED_STARTS = [
  "assinad",
  "assinatura",
  "emargement",
  "firma",
  "imza",
  "podpis",
  "rubrica",
  "signature",
  "signed",
  "unterschrieben",
  "unterschrift",
  "unterzeich",
];

const SIGNED_PARTS = ["署名", "サイン", "서명", "사인"];

const LONGEST = 5;

type Known = { parts: readonly string[]; starts: readonly string[]; words?: ReadonlySet<string> };

function speaksOf(label: string, { parts, starts, words }: Known): boolean {
  const said = normalizeHeader(label).split(" ");

  return (
    said.length <= LONGEST &&
    (said.some((word) => words?.has(word) || starts.some((start) => word.startsWith(start))) ||
      parts.some((part) => label.includes(part)))
  );
}

/** The day somebody was born is on many lists, and is never the day of a training. */
export function isBirthHeader(label: string): boolean {
  return speaksOf(label, { parts: BIRTH_PARTS, starts: BIRTH_STARTS, words: BIRTH_WORDS });
}

/** What stands under it says who was there, and never which training it was or when. */
export function isSignatureHeader(label: string): boolean {
  return speaksOf(label, { parts: SIGNED_PARTS, starts: SIGNED_STARTS });
}
