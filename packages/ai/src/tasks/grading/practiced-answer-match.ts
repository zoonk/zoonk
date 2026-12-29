import { getBaseLanguage, isWrittenInLatin } from "@zoonk/utils/languages";
import { removeAccents } from "@zoonk/utils/string";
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

/**
 * A romanization as anyone types it: no tone marks, tone numbers, apostrophes or spaces, "v" or "u"
 * for "ü", and a long Japanese vowel written either way ("arigatō", "arigatou").
 */
function toRomanizationKey({ language, text }: { language: string; text: string }): string {
  const letters = removeAccents(text.toLowerCase()).replaceAll(/[^a-z]/gu, "");
  const base = getBaseLanguage(language);

  if (base === "ja") {
    return letters.replaceAll(/ou|oo/gu, "o").replaceAll(/(?<vowel>[aeiu])\k<vowel>/gu, "$<vowel>");
  }

  return base === "zh" ? letters.replaceAll("v", "u") : letters;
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
  /** What the lesson teaches: an accent that tells two of these apart is never a slip. */
  taughtForms: readonly string[];
}): { spelling: string | null } | null {
  const readings = acceptedAnswers.filter((accepted) => isReadingOf({ accepted, sampleAnswer }));
  const match = matchTypedAnswer({ acceptedAnswers, answer, language });

  if (match.kind === "exact") {
    return { spelling: readings.includes(match.acceptedAnswer) ? sampleAnswer : null };
  }

  const typedReading = isWrittenInLatin(answer) && toRomanizationKey({ language, text: answer });

  if (
    typedReading &&
    readings.some(
      (reading) =>
        isWrittenInLatin(reading) &&
        toRomanizationKey({ language, text: reading }) === typedReading,
    )
  ) {
    return { spelling: sampleAnswer };
  }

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
