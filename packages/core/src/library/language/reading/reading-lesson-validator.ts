import { type PublishedAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { getScript, hasLatinLetter } from "@zoonk/utils/languages";
import { buildReadingLessonSteps } from "./reading-lesson-steps";

export type ReadingCheck = { passed: boolean; problem: string };

type Letter = PublishedAlphabetLesson["letters"][number];

const MAX_FORMS = 4;
const JOINING_SCRIPTS = new Set(["Adlm", "Arab", "Mong", "Nkoo", "Syrc"]);
const FINAL_FORM_SCRIPTS = new Set(["Grek", "Hebr"]);

function comparable(text: string): string {
  return text.trim().normalize("NFC").toLowerCase();
}

function isScriptText(text: string): boolean {
  return text.trim().length > 0 && !hasLatinLetter(text);
}

function showsItsSyllable(letter: Letter): boolean {
  return (
    comparable(letter.audioText) === comparable(letter.symbol) ||
    comparable(letter.pronunciation).includes(comparable(letter.audioText))
  );
}

function checkForms({
  letters,
  targetLanguage,
}: {
  letters: readonly Letter[];
  targetLanguage: string;
}): ReadingCheck[] {
  const script = getScript(targetLanguage);
  const withForms = letters.some((letter) => letter.forms.length > 0);

  const scriptRule = JOINING_SCRIPTS.has(script)
    ? { passed: withForms, problem: "A connected script's letters have no joining forms." }
    : {
        passed: FINAL_FORM_SCRIPTS.has(script) || !withForms,
        problem: "Letters of a script without positional forms have forms.",
      };

  return [
    {
      passed: letters.every(
        (letter) =>
          letter.forms.length <= MAX_FORMS &&
          letter.forms.every((form) => form.label.trim() && isScriptText(form.symbol)),
      ),
      problem: `A letter has more than ${MAX_FORMS} forms, or a form without its label or symbol.`,
    },
    scriptRule,
  ];
}

function keepsEveryScreen(lesson: PublishedAlphabetLesson): boolean {
  const kinds = buildReadingLessonSteps({ audioUrls: new Map(), content: lesson }).map(
    (step) => step.kind,
  );

  const count = (kind: string) => kinds.filter((current) => current === kind).length;

  return (
    count("explanation") === lesson.intro.length &&
    count("alphabet") === lesson.letters.length &&
    count("summary") === 1
  );
}

export function checkReadingLesson({
  lesson,
  targetLanguage,
}: {
  lesson: PublishedAlphabetLesson;
  targetLanguage: string;
}): ReadingCheck[] {
  const symbols = lesson.letters.map((letter) => letter.symbol.trim());

  return [
    { passed: new Set(symbols).size === symbols.length, problem: "Two letters share a symbol." },
    {
      passed: symbols.every((symbol) => isScriptText(symbol)),
      problem: "A symbol is empty or written in Latin letters.",
    },
    {
      passed: lesson.letters.every((letter) => hasLatinLetter(letter.readingAid)),
      problem: "A letter's romanization has no Latin letters.",
    },
    {
      passed: lesson.letters.every((letter) => letter.audioText.trim().length > 0),
      problem: "A letter has no text for its audio.",
    },
    ...checkForms({ letters: lesson.letters, targetLanguage }),
    {
      passed: lesson.letters.every((letter) => showsItsSyllable(letter)),
      problem: "A card plays a syllable its sound cue never shows.",
    },
    {
      passed: keepsEveryScreen(lesson),
      problem: "A screen was lost when the lesson's steps were built.",
    },
  ];
}

/**
 * What a fix has to pass: every check the lesson it replaces passes. Learners already read the rest
 * as it is, so it's no reason to lose a lesson the fix made better.
 */
export function checkReadingFix({
  fixed,
  lesson,
  targetLanguage,
}: {
  fixed: PublishedAlphabetLesson;
  lesson: PublishedAlphabetLesson;
  targetLanguage: string;
}): ReadingCheck[] {
  const before = checkReadingLesson({ lesson, targetLanguage });

  return checkReadingLesson({ lesson: fixed, targetLanguage }).filter(
    (_, index) => before[index]?.passed,
  );
}
