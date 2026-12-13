import { detectLanguage } from "@/lib/text-language";
import { type CodeCheckResult } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type MindMapChapter } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";

/** The prompt's word targets for each label; the picture letters every word on a phone screen. */
const WORD_TARGETS = {
  branchTitle: 3,
  centralIdea: 20,
  columnName: 3,
  columnPoint: 5,
  comparisonTitle: 5,
  explanation: 15,
  point: 7,
  summary: 22,
  title: 6,
} as const;

const MAP_WORD_TARGET = 230;

/** A target, not a wall: a label fails only when it runs more than a fifth past it. */
const LENGTH_SLACK = 1.2;

/** The prompt asks for 4 to 6; production keeps a map of 3 but a learner gets less of the chapter. */
const MIN_BRANCHES = 4;

/** Long enough to carry a lesson's subject rather than grammar. */
const MIN_STEM_WORD = 5;
const STEM_LENGTH = 6;

const MARKUP =
  /\*\*[^*\s][^*]*\*\*|`|[“”"]|(?:^|\s)_[^_\s][^_]*_(?=$|[\s.,;:!?])|\p{Extended_Pictographic}/u;

const NUMBER = /\p{N}/u;
const CODE_LIKE = /[@_()/]|\p{Ll}\p{Lu}|\p{Lu}{2}/u;

/** Lessons write formulas in LaTeX and maps in symbols, so a formula is the judge's to compare. */
const FORMULA = /[\p{Script=Greek}²³₀-₉√∞=^]/u;

type Label = { kind: keyof typeof WORD_TARGETS; text: string; where: string };

type MindMapCheckCriterion = "branches" | "faithful" | "readable";

type Problem = { criterion: MindMapCheckCriterion; text: string };

function listLabels(structure: MindMapStructure): Label[] {
  return [
    { kind: "title", text: structure.title, where: "the title" },
    { kind: "centralIdea", text: structure.centralIdea, where: "the central idea" },
    ...structure.branches.flatMap((branch, index): Label[] => [
      { kind: "branchTitle", text: branch.title, where: `branch ${index + 1}'s title` },
      { kind: "explanation", text: branch.explanation, where: `branch ${index + 1}'s sentence` },
      ...branch.points.map((point, pointIndex): Label => ({
        kind: "point",
        text: point,
        where: `branch ${index + 1}'s point ${pointIndex + 1}`,
      })),
    ]),
    ...(structure.comparison
      ? [
          {
            kind: "comparisonTitle" as const,
            text: structure.comparison.title,
            where: "the comparison's title",
          },
          ...structure.comparison.columns.flatMap((column, index): Label[] => [
            { kind: "columnName", text: column.name, where: `comparison column ${index + 1}` },
            ...column.points.map((point, pointIndex): Label => ({
              kind: "columnPoint",
              text: point,
              where: `comparison column ${index + 1}'s point ${pointIndex + 1}`,
            })),
          ]),
        ]
      : []),
    { kind: "summary", text: structure.summary, where: "the summary" },
  ];
}

function countWords(text: string): number {
  return text.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function compact(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]/gu, "");
}

function lessonText(lesson: MindMapChapter["lessons"][number]): string {
  return [
    lesson.title,
    lesson.canDo ?? "",
    ...lesson.summary,
    ...lesson.screens.flatMap((screen) => [screen.title ?? "", screen.text]),
  ].join(" ");
}

/** A heading in Title Case capitalizes ordinary words, so only its inner capitals mark a name. */
function isTitleCase(words: readonly string[]): boolean {
  const long = words.filter((word) => word.length >= 4);
  const capitalized = long.filter((word) => /^\p{Lu}/u.test(word));
  return long.length > 1 && capitalized.length * 2 > long.length;
}

/** "IDs" is the plural of an "ID" a lesson names. */
/** Whole numbers, so a map's "$33" doesn't pass on a lesson's "$1,331". */
function numbersIn(text: string): Set<string> {
  return new Set(
    (text.match(/\p{N}+(?:[.,]\p{N}+)*/gu) ?? []).map((number) => number.replaceAll(/[.,]/gu, "")),
  );
}

function toTerm(word: string): string {
  return /^\p{Lu}{2,}s$/u.test(word) ? word.slice(0, -1) : word;
}

/**
 * Numbers, names, acronyms and code (`hasRole`, `@Secured`, `JWT`) are the facts a map can invent
 * that code can find: each must appear in a lesson. A capital that starts a sentence is sentence
 * case, so only its inner capitals count.
 */
function findUngroundedTerms({
  chapter,
  labels,
}: {
  chapter: MindMapChapter;
  labels: Label[];
}): Problem[] {
  const text = [chapter.title, ...chapter.lessons.map(lessonText)].join(" ");
  const source = compact(text);
  const sourceNumbers = numbersIn(text);

  const grounded = (term: string) =>
    source.includes(compact(toTerm(term))) &&
    [...numbersIn(term)].every((number) => sourceNumbers.has(number));

  return labels.flatMap((label) => {
    const raw = label.text.split(/\s+/u);
    const words = raw.map((word) => word.replaceAll(/^[^\p{L}\p{N}@_/]+|[^\p{L}\p{N})]+$/gu, ""));
    const titleCase = isTitleCase(words);

    const terms = words.filter((word, index) => {
      if (FORMULA.test(word)) {
        return false;
      }

      const startsSentence = index === 0 || /[.!?:;]$/u.test(raw[index - 1] ?? "");
      const capitalized = !startsSentence && !titleCase && /\p{Lu}/u.test(word);
      return NUMBER.test(word) || CODE_LIKE.test(word) || capitalized;
    });

    return terms
      .filter((term) => !grounded(term))
      .map((term) => ({
        criterion: "faithful" as const,
        text: `${label.where} has '${term}', which no lesson says.`,
      }));
  });
}

function stems(text: string): Set<string> {
  const words = text
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u);

  return new Set(
    words.filter((word) => word.length >= MIN_STEM_WORD).map((word) => word.slice(0, STEM_LENGTH)),
  );
}

/**
 * A teaching lesson is on the map when the map uses a word only that lesson's title and screen
 * headings use. A lesson with no teaching screens (a challenge) adds no concept of its own.
 */
function findLeftOutLessons({
  chapter,
  structure,
}: {
  chapter: MindMapChapter;
  structure: MindMapStructure;
}): Problem[] {
  const headline = (lesson: MindMapChapter["lessons"][number]) =>
    stems([lesson.title, ...lesson.screens.map((screen) => screen.title ?? "")].join(" "));

  const mapStems = stems(
    listLabels(structure)
      .map((label) => label.text)
      .join(" "),
  );

  const chapterStems = stems(chapter.title);

  return chapter.lessons.flatMap((lesson, index) => {
    if (lesson.screens.length === 0) {
      return [];
    }

    const others = chapter.lessons.filter((_, otherIndex) => otherIndex !== index);
    const otherStems = new Set(others.flatMap((other) => [...headline(other)]));

    const own = [...headline(lesson)].filter(
      (stem) => !otherStems.has(stem) && !chapterStems.has(stem),
    );

    return own.length > 0 && own.every((stem) => !mapStems.has(stem))
      ? [
          {
            criterion: "branches" as const,
            text: `Lesson ${index + 1} (${lesson.title}) is left out.`,
          },
        ]
      : [];
  });
}

function findLongLabels(labels: Label[]): Problem[] {
  const long = labels.flatMap((label) => {
    const words = countWords(label.text);
    const target = WORD_TARGETS[label.kind];

    return words > Math.ceil(target * LENGTH_SLACK)
      ? [`${label.where} has ${words} words for a target of ${target}`]
      : [];
  });

  const total = countWords(labels.map((label) => label.text).join(" "));

  const all =
    total > Math.ceil(MAP_WORD_TARGET * LENGTH_SLACK)
      ? [...long, `the map has ${total} words for a target of ${MAP_WORD_TARGET}`]
      : long;

  return all.map((text) => ({
    criterion: "readable",
    text: `Too long to read on a phone: ${text}.`,
  }));
}

function findMarkup(labels: Label[]): Problem[] {
  return labels
    .filter((label) => MARKUP.test(label.text))
    .map((label) => ({
      criterion: "readable" as const,
      text: `${label.where} letters markdown, quotation marks or an emoji: ${label.text}`,
    }));
}

function findWrongLanguage({
  chapter,
  labels,
}: {
  chapter: MindMapChapter;
  labels: Label[];
}): Problem[] {
  const detected = detectLanguage(labels.map((label) => label.text).join(" "));

  return detected && detected !== chapter.language
    ? [{ criterion: "readable", text: `The map is in ${detected}, not ${chapter.language}.` }]
    : [];
}

function findFewBranches(structure: MindMapStructure): Problem[] {
  return structure.branches.length < MIN_BRANCHES
    ? [
        {
          criterion: "branches",
          text: `The map has ${structure.branches.length} branches; the prompt asks for 4 to 6.`,
        },
      ]
    : [];
}

/**
 * What code can tell about a map: names and numbers no lesson has, a teaching lesson left out,
 * labels too long for a phone, lettered markup, the wrong language and too few branches. Whether
 * each sentence says what the lessons say is the judge's.
 */
export function checkMindMap({
  chapter,
  structure,
}: {
  chapter: MindMapChapter;
  structure: MindMapStructure;
}): Omit<CodeCheckResult, "judgedOutput"> {
  const labels = listLabels(structure);

  const checks = [
    findUngroundedTerms({ chapter, labels }),
    findLeftOutLessons({ chapter, structure }),
    findLongLabels(labels),
    findMarkup(labels),
    findWrongLanguage({ chapter, labels }),
    findFewBranches(structure),
  ];

  const problems = checks.flat();

  return {
    criteria: [...new Set(problems.map((problem) => problem.criterion))],
    passed: checks.filter((found) => found.length === 0).length,
    problems: problems.map((problem) => problem.text),
    total: checks.length,
  };
}
