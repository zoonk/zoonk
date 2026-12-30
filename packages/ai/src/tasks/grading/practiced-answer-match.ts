import { getBaseLanguage, isWrittenInLatin } from "@zoonk/utils/languages";
import { matchTypedAnswer, normalizeTypedAnswer } from "./typed-answer-match";

const HAN = /\p{Script=Han}/u;

/** German without its umlaut keys: "schoen" and "heisse" are how everyone types them. */
const GERMAN_DIGRAPHS: readonly (readonly [string, string])[] = [
  ["ä", "ae"],
  ["ö", "oe"],
  ["ü", "ue"],
  ["ß", "ss"],
];

function toGermanKeyboard(text: string): string {
  return GERMAN_DIGRAPHS.reduce(
    (typed, [letter, digraph]) => typed.replaceAll(letter, digraph),
    text.normalize("NFC").toLowerCase(),
  );
}

const TONED = new Set(["yue", "zh"]);
/** A pinyin mark and the number typed for it, "ǎ" for "a3"; Jyutping writes the number itself. */
const TONE_MARKS = new Map([
  ["\u0304", "1"],
  ["\u0301", "2"],
  ["\u030C", "3"],
  ["\u0300", "4"],
]);
/** A number right after a syllable is its tone, and one apart from it is a number: "3 dian3". */
const TONE = /[\u0304\u0301\u030C\u0300]|(?<=[\p{L}\p{M}])[0-6](?!\d)/gu;
const NEUTRAL_TONES = new Set(["0", "5"]);

type Romanization = { letters: string; tones: string };

/** "arigatō", "arigatou" and "arigatoo" are one word, and "arigato" could be another. */
function spellLongVowels({ language, text }: { language: string; text: string }): string {
  const written = text.replaceAll(
    language === "ja" ? /(?<vowel>[a-z])[\u0304\u0302]/gu : /(?<vowel>[a-z])\u0304/gu,
    "$<vowel>$<vowel>",
  );

  return language === "ja" ? written.replaceAll("oo", "ou") : written;
}

/**
 * A romanization as anyone types it: no spaces, apostrophes or marks, tones as marks or numbers,
 * "v" or "u" for "ü", and a long vowel with its line or doubled. A number stays, since "3 ji" isn't
 * "5 ji".
 */
function readRomanization({ language, text }: { language: string; text: string }): Romanization {
  const base = getBaseLanguage(language);
  const spelled = text.normalize("NFKC").toLowerCase().normalize("NFD");
  const isToned = TONED.has(base);

  const tones = isToned
    ? (spelled.match(TONE) ?? [])
        .map((tone) => TONE_MARKS.get(tone) ?? tone)
        .filter((tone) => base !== "zh" || !NEUTRAL_TONES.has(tone))
        .join("")
    : "";

  const untoned = isToned
    ? spelled.replaceAll(TONE, "")
    : spellLongVowels({ language: base, text: spelled });

  const letters = untoned
    .replaceAll(/(?<=\d)[^\p{L}\d]+(?=\d)/gu, ".")
    .replaceAll(/(?<!\d)\.|\.(?!\d)|(?<=[\p{L}\d])-|-(?!\d)|[^\p{L}\d.-]/gu, "");

  return { letters: base === "zh" ? letters.replaceAll("v", "u") : letters, tones };
}

/** Another word the lesson teaches is typed the same way once its marks are gone: "mǎi" and "mài". */
function isTaughtApart({
  language,
  reading,
  taughtForms,
}: {
  language: string;
  reading: string;
  taughtForms: readonly string[];
}): boolean {
  const lettersOf = (text: string) => readRomanization({ language, text }).letters;
  const right = listWords(reading);
  const rightLetters = new Set(right.map((word) => lettersOf(word)));

  return taughtForms
    .filter((form) => isWrittenInLatin(form))
    .flatMap((form) => listWords(form))
    .some((word) => !right.includes(word) && rightLetters.has(lettersOf(word)));
}

/** Only a sure yes: the same letters, long vowels, numbers and any tones typed. */
function matchesReading({
  answer,
  language,
  reading,
  taughtForms,
}: {
  answer: string;
  language: string;
  reading: string;
  taughtForms: readonly string[];
}): boolean {
  const typed = readRomanization({ language, text: answer });
  const right = readRomanization({ language, text: reading });

  if (!typed.letters || typed.letters !== right.letters) {
    return false;
  }

  return typed.tones
    ? typed.tones === right.tones
    : !isTaughtApart({ language, reading, taughtForms });
}

/** The accepted answers that spell how the right one is read, not how its script writes it. */
function isReadingOf({ accepted, sampleAnswer }: { accepted: string; sampleAnswer: string }) {
  return (
    (isWrittenInLatin(accepted) && !isWrittenInLatin(sampleAnswer)) ||
    (HAN.test(sampleAnswer) && !HAN.test(accepted))
  );
}

function listWords(text: string): string[] {
  return normalizeTypedAnswer(text).split(" ").filter(Boolean);
}

/** The accent was the point: the word typed without it is another word the lesson teaches. */
function writesTaughtWord({
  acceptedAnswer,
  answer,
  taughtForms,
}: {
  acceptedAnswer: string;
  answer: string;
  taughtForms: readonly string[];
}): boolean {
  const right = new Set(listWords(acceptedAnswer));
  const taught = new Set(taughtForms.flatMap((form) => listWords(form)));

  return listWords(answer).some((word) => !right.has(word) && taught.has(word));
}

/**
 * Code's own yes to an answer typed in a language lesson, or null for the model to judge: the
 * answer itself, or the answer with only its accents missing, or typed in the language's
 * romanization, or in kana for kanji. `spelling` is the right way to write it, to show when the
 * learner wrote it another way.
 */
export function matchPracticedAnswer({
  acceptedAnswers,
  answer,
  language,
  sampleAnswer,
  taughtForms,
}: {
  acceptedAnswers: readonly string[];
  answer: string;
  language: string;
  sampleAnswer: string;
  /** What the lesson teaches, as written and romanized: a mark that tells two apart is no slip. */
  taughtForms: readonly string[];
}): { spelling: string | null } | null {
  const readings = acceptedAnswers.filter((accepted) => isReadingOf({ accepted, sampleAnswer }));
  const romanized = readings.filter((reading) => isWrittenInLatin(reading));
  const exact = matchTypedAnswer({ acceptedAnswers, answer, language });

  if (exact.kind === "exact") {
    return { spelling: readings.includes(exact.acceptedAnswer) ? sampleAnswer : null };
  }

  if (
    isWrittenInLatin(answer) &&
    romanized.some((reading) => matchesReading({ answer, language, reading, taughtForms }))
  ) {
    return { spelling: sampleAnswer };
  }

  // A mark missing from a romanization can make another word, so only the check above takes one.
  const match = matchTypedAnswer({
    acceptedAnswers: acceptedAnswers.filter((accepted) => !romanized.includes(accepted)),
    answer,
    language,
  });

  const typedInGerman =
    getBaseLanguage(language) === "de"
      ? acceptedAnswers.find(
          (accepted) =>
            matchTypedAnswer({
              acceptedAnswers: [toGermanKeyboard(accepted)],
              answer: toGermanKeyboard(answer),
              language,
            }).kind === "exact",
        )
      : undefined;

  const acceptedAnswer = match.kind === "typo" ? match.acceptedAnswer : typedInGerman;

  return acceptedAnswer && !writesTaughtWord({ acceptedAnswer, answer, taughtForms })
    ? { spelling: readings.includes(acceptedAnswer) ? sampleAnswer : acceptedAnswer }
    : null;
}
