import { type Criterion, type TaskCodeChecks } from "@/lib/types";
import { type LessonCover } from "@zoonk/ai/tasks/lessons/_utils/normalize-lesson-covers";
import { type LessonCoversParams } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { toGraphemes } from "@zoonk/utils/graphemes";
import { NO_SPACE_SCRIPT, countWords, normalizeString } from "@zoonk/utils/string";

/** Two lines of a phone's cover hold about this much; the prompt aims well under it. */
const MOST_CHARACTERS = { alphabet: 105, noSpaces: 50 } as const;

const SET_TITLE_WORDS = { max: 5, min: 2 } as const;

const QUESTION = /[?？¿]/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

const BANNED_OPENINGS: Record<string, RegExp> = {
  de: /^(?:lern|entdeck|versteh|erkund|meister|erfahr)/iu,
  en: /^(?:learn|discover|understand|explore|master)\b/iu,
  es: /^(?:aprend|descubr|entiend|comprend|explor|domin|conoc)/iu,
  pt: /^(?:aprend|descubr|entend|compreend|explor|domin|conheç)/iu,
};

/** "Who paid for it." after the scene. A clause that opens with "when" or "how" can be a statement, so it passes. */
const SILENT_QUESTION: Record<string, RegExp> = {
  de: /[.:!]\s+(?:warum|wieso|wer|wem|wen|was|welche[rsnm]?|wo|woher|wohin)\b[^,]*\.$/iu,
  en: /[.:!]\s+(?:who|whose|what|which|where|why)\b[^,]*\.$/iu,
  es: /[.:!]\s+(?:quién|quiénes|qué|cuál|cuáles|cuánt[oa]s?|dónde|por qué)\s[^,]*\.$/iu,
  pt: /[.:!]\s+(?:quem|o que|qual|quais|quant[oa]s?|onde|por que)\s[^,]*\.$/iu,
};

export const LESSON_COVERS_CRITERIA: Criterion[] = [
  {
    expectations:
      "Read each line as a tired learner on a phone who has never studied the subject. It shows one concrete everyday moment (a person, a place, a thing, a number) where exactly this lesson is what's missing, then what they get, and it makes them want to open the lesson. Notice a line that restates the title or description in other words, one that would fit the lesson beside it, one that says nothing you can picture, and one that gives the answer away. A flat line costs a learner who scrolls past the lesson.",
    id: "line",
    label: "Makes you want to open it",
  },
  {
    expectations:
      "Check each line against the lesson's title and description and against the real world: the scene really happens that way, its numbers work, its fact or rule is right, and it promises nothing the lesson doesn't cover. On slavery, war, abuse, illness or death the line is sober. A false scene teaches a wrong fact before the lesson opens, and is the costliest flaw here.",
    id: "truth",
    label: "True and no bigger than the lesson",
  },
  {
    expectations:
      "Every line reads on the first pass, in natural words of the course's language as people there write it, with no term the lesson is there to teach, no clipped telegraphic fragment and no translated phrasing. In a practitioner's course the field's daily terms are plain words. Notice jargon, stiff phrasing, and lines of one chapter all built the same way.",
    id: "plain",
    label: "Plain and natural",
  },
  {
    expectations:
      "Check each picture's name: it's a thing that is in the line or that the lesson is about, so a reader connects the two at once, and it tells this lesson from its neighbors. Notice a stand-in (a light bulb for an idea, a brain for a skill, a book for a subject, a gavel for a law), a sign or page that has to be read when the scene had a thing to show, and a thing nobody would connect with the line.",
    id: "picture",
    label: "Picture reads",
  },
  {
    expectations:
      "Read each setTitle as the heading over the lesson it's on and up to three after it. It says plainly what those lessons share, fits all of them, and reads like a heading a person would write. Notice one that names only its first lesson, one too vague to tell it from the chapter, and one that covers lessons already past.",
    id: "setTitle",
    label: "Names the set",
  },
];

function checkLine({
  cover: { line },
  language,
  title,
}: {
  cover: LessonCover;
  language: string;
  title: string;
}): string[] {
  const most = NO_SPACE_SCRIPT.test(line) ? MOST_CHARACTERS.noSpaces : MOST_CHARACTERS.alphabet;
  const length = toGraphemes(line).length;

  return [
    length > most && `"${line}" has ${length} characters; two lines hold about ${most}.`,
    SILENT_QUESTION[language]?.test(line) && `"${line}" asks a question without its mark.`,
    QUESTION.test(line) && `"${line}" asks a question.`,
    BANNED_OPENINGS[language]?.test(line) && `"${line}" opens with a banned verb.`,
    normalizeString(line).includes(normalizeString(title)) && `"${line}" repeats "${title}".`,
    KANA.test(line) !== (language === "ja") && `"${line}" isn't in ${language}.`,
  ].filter((problem) => typeof problem === "string");
}

/** The first word after the scene: "See", "Veja" or "Sieh" under every lesson reads like a form. */
function findRepeatedCalls(covers: readonly LessonCover[]): string[] {
  const calls = covers.map(({ line }) => /[.:!]\s+(?<call>\p{L}+)/u.exec(line)?.groups?.call ?? "");

  const repeated = [...new Set(calls.filter(Boolean))].filter(
    (call) => calls.filter((other) => other === call).length > Math.max(1, covers.length / 2),
  );

  return repeated.map((call) => `"${call}" starts the second half of most lines.`);
}

function checkSetTitle({ setTitle, title }: { setTitle: string | null; title: string }): string[] {
  if (!setTitle) {
    return [`The set that starts at "${title}" has no name of its own.`];
  }

  const words = countWords(setTitle);

  return !NO_SPACE_SCRIPT.test(setTitle) &&
    (words < SET_TITLE_WORDS.min || words > SET_TITLE_WORDS.max)
    ? [`The set title "${setTitle}" has ${words} words.`]
    : [];
}

export const checkLessonCoversOutput: TaskCodeChecks = ({ output, testCase }) => {
  const covers = JSON.parse(output) as LessonCover[];
  const { language, lessons } = testCase.userInput as LessonCoversParams;

  const perLesson = covers.flatMap((cover, index) => {
    const title = lessons[index]?.title ?? "";

    return [
      { criterion: "line", problems: checkLine({ cover, language, title }) },
      {
        criterion: "picture",
        problems: cover.picture ? [] : [`"${title}" has no picture from the list.`],
      },
      { criterion: "setTitle", problems: checkSetTitle({ setTitle: cover.setTitle, title }) },
    ];
  });

  const checks = [...perLesson, { criterion: "plain", problems: findRepeatedCalls(covers) }];
  const failed = checks.filter((check) => check.problems.length > 0);

  return {
    criteria: [...new Set(failed.map((check) => check.criterion))],
    passed: checks.length - failed.length,
    problems: failed.flatMap((check) => check.problems),
    total: checks.length,
  };
};
