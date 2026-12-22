import { type ChordQuality } from "./music";

const SOLFEGE: Partial<Record<string, string[]>> = {
  es: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
  fr: ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"],
  it: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
  ja: ["ド", "レ", "ミ", "ファ", "ソ", "ラ", "シ"],
  ko: ["도", "레", "미", "파", "솔", "라", "시"],
  pt: ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"],
  tr: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
};

/** "Cis", "Es" and "As", with H for B and B for B flat: notes are words in German and Polish, never a letter with a sign. */
function germanNoteName(letter: string, accidental: string): string {
  if (letter === "B" && accidental === "b") {
    return "B";
  }

  const stem = letter === "B" ? "H" : letter;
  const flat = /[AE]/u.test(stem) ? "s" : "es";
  const ending = { "#": "is", b: flat }[accidental] ?? "";

  return `${stem}${ending}`;
}

const NAMES_NOTES_IN_WORDS = new Set(["de", "pl"]);

/** Notes are ド and 도 on the keys, but a chord or a guitar string goes by its letter. */
const NAMES_CHORDS_BY_LETTER = new Set(["ja", "ko"]);

function nameNote({
  locale,
  note,
  syllables,
}: {
  locale: string;
  note: string;
  syllables?: readonly string[];
}): string {
  const letter = note.charAt(0);
  const accidental = /^[#b]/u.exec(note.slice(1))?.[0] ?? "";

  if (NAMES_NOTES_IN_WORDS.has(locale.slice(0, 2))) {
    return germanNoteName(letter, accidental);
  }

  const sign = { "#": "♯", b: "♭" }[accidental] ?? "";
  return `${syllables?.["CDEFGAB".indexOf(letter)] ?? letter}${sign}`;
}

export function displayNoteName(note: string, locale: string): string {
  return nameNote({ locale, note, syllables: SOLFEGE[locale.slice(0, 2)] });
}

/** The name an open guitar string goes by. */
export function displayStringName(note: string, locale: string): string {
  return NAMES_CHORDS_BY_LETTER.has(locale.slice(0, 2))
    ? nameNote({ locale, note })
    : displayNoteName(note, locale);
}

/** The root as a chord's name writes it: German and Polish put a minor chord's in lowercase ("c-Moll"). */
export function displayChordRoot({
  locale,
  quality,
  root,
}: {
  locale: string;
  quality: ChordQuality;
  root: string;
}): string {
  const name = displayStringName(root, locale);
  const isMinor = quality === "minor" || quality === "minor7";

  return isMinor && NAMES_NOTES_IN_WORDS.has(locale.slice(0, 2)) ? name.toLowerCase() : name;
}

const CHORD_SUFFIX: Record<ChordQuality, string> = {
  augmented: "aug",
  diminished: "dim",
  dominant7: "7",
  major: "",
  major7: "maj7",
  minor: "m",
  minor7: "m7",
};

/** "Em", as songbooks print it: a chord's symbol goes by letter even where its name is "mi menor". */
export function displayChordSymbol({
  locale,
  quality,
  root,
}: {
  locale: string;
  quality: ChordQuality;
  root: string;
}): string {
  return `${nameNote({ locale, note: root })}${CHORD_SUFFIX[quality]}`;
}

/** What a singer sings: syllables in every language, since the key is the singer's own. */
export function displaySungName(note: string, locale: string): string {
  const language = locale.slice(0, 2);
  const syllable = displayNoteName(note, SOLFEGE[language] ? language : "it");

  return language === "en" ? syllable.replace("Si", "Ti") : syllable;
}
