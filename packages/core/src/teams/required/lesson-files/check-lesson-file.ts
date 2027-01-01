import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { isValidLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { buildScreens } from "../../../content-fixes/handlers/lesson-screens/build";
import { companyScreenProblems } from "../../../content-fixes/handlers/lesson-screens/company-rules";
import { setScreensSchema } from "../../../content-fixes/handlers/lesson-screens/schema";
import { toNewScreenLesson } from "../../../content-fixes/handlers/lesson-screens/snapshot";
import { LEGAL_PROMISES } from "../../../requirements/legal-promises";
import { type Requirement } from "../../../requirements/requirement-contract";
import { listCourseLanguages } from "../_utils/law-lessons";
import { type FileLesson, type LessonFile, toScreenList } from "./lesson-file";

type FileScreen = FileLesson["screens"][number];

const MIN_SCREENS = 6;
const MAX_SCREENS = 12;
const MIN_CHECKS = 2;
const LAST_QUESTIONS = 10;

/** With more right answers than this that are the longest, whoever only looks at length does well. */
const MOST_LONGEST = 4;

const MAX_TEXT = 320;
const MAX_OPTION = 90;

/** Shorter ones, such as "Tell Dana", may say the same in two lessons. */
const SAME_TEXT_FROM = 40;

const PROMISES = [...LEGAL_PROMISES, /guarant/iu, /\bgarant/iu];

const WORDS_ONLY = ["citation", "mediaAssetId", "picture"] as const;

type Option = { isCorrect: boolean; text: string };

function optionsOf({ content }: FileScreen): Option[] {
  const options = content?.options;

  return Array.isArray(options)
    ? options.flatMap((option) =>
        isJsonObject(option) && typeof option.text === "string"
          ? [{ isCorrect: option.isCorrect === true, text: option.text }]
          : [],
      )
    : [];
}

function isLongest(options: readonly Option[]): boolean {
  const right = options.find(({ isCorrect }) => isCorrect)?.text.length ?? 0;
  return options.every(({ isCorrect, text }) => isCorrect || text.length < right);
}

function serverProblems(lesson: FileLesson, language: string): string[] {
  const parsed = setScreensSchema.safeParse({ ...toScreenList(lesson), version: 0 });

  if (!parsed.success) {
    return parsed.error.issues.map(({ message, path }) => `${path.join(".")}: ${message}`);
  }

  const problems: string[] = [];
  const list = parsed.data;

  const empty = toNewScreenLesson({
    language,
    skillIds: ["the lesson's own"],
    targetLanguage: null,
    title: "",
  });

  const { screens } = buildScreens({
    byCompany: true,
    lesson: empty,
    list,
    problems,
    vocabulary: {
      media: [],
      mediaLinks: [],
      sentenceRefs: new Map(),
      sentences: [],
      wordRefs: new Map(),
      words: [],
    },
  });

  return [...problems, ...companyScreenProblems({ lesson: empty, list, screens })];
}

function sizeProblems({ screens }: FileLesson): string[] {
  return screens.flatMap((screen, index) => {
    const place = `screens[${String(index)}]`;

    const texts = [screen.content?.text, screen.content?.context, screen.content?.reveal].filter(
      (text) => typeof text === "string",
    );

    return [
      ...texts
        .filter((text) => text.length > MAX_TEXT)
        .map(
          (text) =>
            `${place}: ${String(text.length)} characters don't fit a phone. Keep it under ${String(MAX_TEXT)}, better about 220.`,
        ),
      ...optionsOf(screen)
        .filter(({ text }) => text.length > MAX_OPTION)
        .map(({ text }) => `${place}: the option "${text}" is too long. Keep it under 60.`),
      ...WORDS_ONLY.filter((field) => screen[field] !== undefined).map(
        (field) => `${place}.${field}: leave it out. These lessons work with words alone.`,
      ),
    ];
  });
}

function promiseProblems(words: unknown): string[] {
  return collectJsonStrings(words).flatMap((text) => {
    const said = PROMISES.map((promise) => promise.exec(text)?.[0]).find(Boolean);
    return said ? [`"${said}" promises what we can't: ${text}`] : [];
  });
}

function wordProblems({ ideas, screens }: FileLesson): string[] {
  return promiseProblems({ ideas, screens: screens.map(({ content }) => content) });
}

function rightAnswerProblems(checks: readonly FileScreen[]): string[] {
  const options = checks.map((check) => optionsOf(check)).filter(({ length }) => length > 0);

  if (options.length < MIN_CHECKS) {
    return [];
  }

  return [
    ...(options.every(([first]) => first?.isCorrect)
      ? ["the right answer is always the first one. Move some."]
      : []),
    ...(options.every((list) => isLongest(list))
      ? ["the right answer is always the longest one. Make a wrong one as long and as specific."]
      : []),
  ];
}

function lessonProblems(lesson: FileLesson, language: string): string[] {
  const checks = lesson.screens.filter(({ kind }) => kind === "check");
  const count = lesson.screens.length;

  return [
    ...(count < MIN_SCREENS || count > MAX_SCREENS
      ? [`${String(count)} screens. A lesson has ${String(MIN_SCREENS)} to ${String(MAX_SCREENS)}.`]
      : []),
    ...(checks.length < MIN_CHECKS
      ? [
          `${String(checks.length)} checks. A lesson asks at least ${String(MIN_CHECKS)}: practice asks them again later.`,
        ]
      : []),
    ...rightAnswerProblems(checks),
    ...serverProblems(lesson, language),
    ...sizeProblems(lesson),
    ...wordProblems(lesson),
  ];
}

function lastQuestionProblems(questions: FileLesson, language: string): string[] {
  const { screens } = questions;
  const longest = screens.filter((screen) => isLongest(optionsOf(screen))).length;

  return [
    ...(screens.length !== LAST_QUESTIONS || screens.some(({ kind }) => kind !== "check")
      ? [`the end is ${String(LAST_QUESTIONS)} checks and nothing else.`]
      : []),
    ...(longest > MOST_LONGEST
      ? [
          `in ${String(longest)} of them the right answer is the longest one. Keep it to ${String(MOST_LONGEST)}.`,
        ]
      : []),
    ...rightAnswerProblems(screens),
    ...serverProblems(questions, language),
    ...sizeProblems(questions),
    ...wordProblems(questions),
  ];
}

type AnyLesson = LessonFile["lessons"][number];

/** What people are taught on a drawing. Its tries and its questions ask, which isn't yet teaching. */
const TEACHES = /^(?:cases|first|opening|uses)(?:\.|$)/u;

/** The lines of the card a lesson teaches, and with `isAsking` the ones it only asks about too. */
function coveredIn(lesson: AnyLesson, { isAsking }: { isAsking: boolean }): Set<string> {
  if ("drawn" in lesson) {
    const parts = Object.entries(lesson.covers).filter(([at]) => isAsking || TEACHES.test(at));
    return new Set(parts.flatMap(([, ids]) => ids));
  }

  return covered(isAsking ? lesson.screens : lesson.screens.filter(({ kind }) => kind !== "check"));
}

function covered(screens: readonly FileScreen[]) {
  return new Set(screens.flatMap(({ covers }) => covers ?? []));
}

/** Whoever checks the law finds each line of it on a screen of the lesson the card says, and in a last question. */
function coverProblems(file: LessonFile, card: Requirement): string[] {
  const taught = card.asks.filter(({ by }) => by === "lesson").map(({ id }) => id);
  const asked = covered(file.questions.screens);

  const named = [
    ...file.lessons.flatMap((lesson) => [...coveredIn(lesson, { isAsking: true })]),
    ...asked,
  ].filter((id) => !taught.includes(id));

  return [
    ...[...new Set(named)].map(
      (id) => `covers: the card asks no lesson for "${id}". It asks for ${taught.join(", ")}.`,
    ),
    ...card.lessons.flatMap(({ covers }, index) => {
      const lesson = file.lessons.find((one) => one.lesson === index + 1);

      if (!lesson) {
        return [`lesson ${String(index + 1)} is missing. The card names ${card.lessons.length}.`];
      }

      // A question about it isn't yet teaching it.
      const has = coveredIn(lesson, { isAsking: false });

      return covers
        .filter((id) => taught.includes(id) && !has.has(id))
        .map(
          (id) => `lesson ${String(index + 1)}: no screen teaches "${id}", which the card asks.`,
        );
    }),
    ...taught
      .filter((id) => !asked.has(id))
      .map((id) => `questions: none is about "${id}", which the card asks.`),
  ];
}

function placeProblems(file: LessonFile, card: Requirement): string[] {
  const places = file.lessons.map(({ lesson }) => lesson);

  return [
    ...places
      .filter((place) => place > card.lessons.length)
      .map((place) => `lesson ${String(place)}: the card has only ${card.lessons.length}.`),
    ...places
      .filter((place, index) => places.indexOf(place) !== index)
      .map((place) => `lesson ${String(place)} is there twice.`),
  ];
}

type Said = { path: string; text: string };

function repeated(said: readonly Said[], describe: (text: string) => string): string[] {
  return [...Map.groupBy(said, ({ text }) => normalizeString(text)).values()].flatMap((same) => {
    const paths = [...new Set(same.map(({ path }) => path))];
    const [first] = same;
    return first && same.length > 1 ? [`${paths.join(" and ")}: ${describe(first.text)}`] : [];
  });
}

function repeatProblems(file: LessonFile): string[] {
  const parts = [
    ...file.lessons.flatMap((lesson) =>
      "drawn" in lesson ? [] : [{ lesson, path: `lesson ${String(lesson.lesson)}` }],
    ),
    { lesson: file.questions, path: "questions" },
  ];

  const questions = parts.flatMap(({ lesson, path }) =>
    lesson.screens.flatMap(({ content }) => {
      const { context = "", question } = content ?? {};

      return typeof context === "string" && typeof question === "string"
        ? [{ path, text: `${context} ${question}`.trim() }]
        : [];
    }),
  );

  const texts = parts.flatMap(({ lesson, path }) =>
    [...new Set(collectJsonStrings(lesson.screens.map(({ content }) => content)))]
      .filter((text) => text.length >= SAME_TEXT_FROM)
      .map((text) => ({ path, text })),
  );

  return [
    ...repeated(questions, (text) => `the same question twice: ${text}`),
    ...repeated(texts, (text) => `the same words in both: ${text}`),
  ];
}

export function checkLessonFile(file: LessonFile, card: Requirement): string[] {
  const { language } = file;

  if (!isValidLocale(language) || !listCourseLanguages(card).includes(language)) {
    return [`language: this course is written in ${listCourseLanguages(card).join(" and ")}.`];
  }

  return [
    ...placeProblems(file, card),
    ...coverProblems(file, card),
    ...file.lessons.flatMap((lesson) =>
      ("drawn" in lesson
        ? promiseProblems(lesson.drawn.words)
        : lessonProblems(lesson, language)
      ).map((problem) => `lesson ${String(lesson.lesson)}: ${problem}`),
    ),
    ...lastQuestionProblems(file.questions, language).map((problem) => `questions: ${problem}`),
    ...repeatProblems(file),
  ];
}
