import { type SituationCheck, checkSituations } from "@/lib/language-course-checks";
import { type TaskCodeChecks } from "@/lib/types";
import { includesAny } from "@/lib/words";
import { findMixedAreaChapters } from "@zoonk/ai/tasks/curriculum/_utils/outline-areas";
import { type CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";
import { countReadingChapters } from "@zoonk/ai/tasks/curriculum/language-course-rules";
import { selectOutlineChapters } from "@zoonk/core/library/curriculum/select-outline-chapters";

export type CourseOutlineExpected = {
  existingBand?: true;
  /** What the title of every chapter on a law the skills name holds, for its lessons to find it. */
  lawName?: string;
  /** Matters some lesson names, each one a part the skills ask for. */
  teaches?: string[];
  tool?: string;
};

type OutlineTool = { essential: boolean; name: string };

type OutlineChapter = {
  lessons?: { canDo?: string; description?: string; reading?: true; scene?: true; title: string }[];
  skillKeys?: string[];
  title: string;
  tools: OutlineTool[];
};

const MAX_TOOL_NAME_WORDS = 8;
const MAX_CHAPTER_TOOLS = 4;

type Outline = { chapters: OutlineChapter[]; uncoveredSkillKeys: string[] };

function getToolProblems({
  chapter,
  level,
  withoutTools,
}: {
  chapter: OutlineChapter;
  level: CourseOutlineParams["level"];
  withoutTools: boolean;
}): string[] {
  const tools = chapter.tools ?? [];
  const where = `Chapter "${chapter.title}"`;
  const taggedForExam = withoutTools && (chapter.skillKeys ?? []).length > 0;

  const names = tools.flatMap((tool) =>
    tool.name.split(/\s+/u).length > MAX_TOOL_NAME_WORDS
      ? [`${where}: the tool "${tool.name}" is a description, not a tool name.`]
      : [],
  );

  return [
    ...names,
    tools.length > MAX_CHAPTER_TOOLS && `${where} lists ${tools.length} tools.`,
    level === "overview" &&
      tools.length > 0 &&
      `${where} is an overview chapter but lists tools; overviews use none.`,
    taggedForExam &&
      tools.length > 0 &&
      `${where} teaches a skill a written exam needs but lists tools; it must teach it without them.`,
  ].filter((problem) => typeof problem === "string");
}

function getAreaProblems({
  chapter,
  params,
}: {
  chapter: OutlineChapter;
  params: CourseOutlineParams;
}): string[] {
  const skills = [...(params.requiredSkills ?? []), ...(params.extendSkills ?? [])];

  return findMixedAreaChapters({
    chapters: [{ skillKeys: chapter.skillKeys ?? [], title: chapter.title }],
    skills,
  }).map(
    (mixed) =>
      `Chapter "${mixed.title}" teaches skills of several areas: ${mixed.areas.join(", ")}.`,
  );
}

function checkChapters({
  chapters,
  params,
}: {
  chapters: OutlineChapter[];
  params: CourseOutlineParams;
}) {
  const checks = chapters.map((chapter) => ({
    area: getAreaProblems({ chapter, params }),
    tools: getToolProblems({
      chapter,
      level: params.level,
      withoutTools: params.withoutTools ?? false,
    }),
  }));

  return {
    hasAreaProblems: checks.some(({ area }) => area.length > 0),
    hasToolProblems: checks.some(({ tools }) => tools.length > 0),
    passed: checks.filter(({ area, tools }) => area.length === 0 && tools.length === 0).length,
    problems: checks.flatMap(({ area, tools }) => [...tools, ...area]),
  };
}

function getKeptChapters({
  chapters,
  existingBand,
  params,
}: {
  chapters: OutlineChapter[];
  existingBand: boolean;
  params: CourseOutlineParams;
}) {
  if (!existingBand) {
    return chapters;
  }

  return selectOutlineChapters({
    chapters: chapters.map((chapter) => ({ ...chapter, skillKeys: chapter.skillKeys ?? [] })),
    plan: {
      extensions: (params.extendSkills ?? []).map((skill) => ({ skill })),
      otherChapterTitles: params.otherLevelChapters ?? [],
      writesWholeBand: false,
    },
  });
}

function missingSkills({
  kept,
  params,
  uncoveredSkillKeys,
}: {
  kept: OutlineChapter[];
  params: CourseOutlineParams;
  uncoveredSkillKeys: string[];
}) {
  const taught = new Set(kept.flatMap((chapter) => chapter.skillKeys ?? []));
  const requested = [...(params.requiredSkills ?? []), ...(params.extendSkills ?? [])];
  return requested.filter(({ key }) => !taught.has(key) || uncoveredSkillKeys.includes(key));
}

function inspectOutline({
  expected,
  output,
  params,
}: {
  expected: CourseOutlineExpected | undefined;
  output: string;
  params: CourseOutlineParams;
}) {
  const { chapters, uncoveredSkillKeys } = JSON.parse(output) as Outline;
  const kept = getKeptChapters({ chapters, existingBand: expected?.existingBand === true, params });
  return { chapters, kept, missing: missingSkills({ kept, params, uncoveredSkillKeys }) };
}

export function countUncoveredSkills({ output, testCase }: Parameters<TaskCodeChecks>[0]) {
  return inspectOutline({
    expected: testCase.expected as CourseOutlineExpected | undefined,
    output,
    params: testCase.userInput as CourseOutlineParams,
  }).missing.length;
}

const PART_NUMBER =
  /\b(?:livro|título|capítulo|seção|seções|subseção|subseções|sección|artigos?|artículos?|book|title|chapter|section|subsection|articles?)\s+(?:[IVXLC]+|\d+)\b/iu;

/** A part's number tells a learner nothing, and a lesson finds its law by its chapter's title. */
function checkLawLessons({
  chapters,
  expected,
}: {
  chapters: OutlineChapter[];
  expected: CourseOutlineExpected | undefined;
}): (string | null)[] {
  const { lawName, teaches = [] } = expected ?? {};

  if (!lawName) {
    return [];
  }

  const onLaw = chapters.filter(({ skillKeys = [] }) => skillKeys.length > 0);
  const lessons = onLaw.flatMap((chapter) => chapter.lessons ?? []);

  const numbered = [
    ...onLaw.map(({ title }) => title),
    ...lessons.flatMap(({ canDo = "", description = "", title }) => [title, description, canDo]),
  ].filter((text) => PART_NUMBER.test(text));

  const unnamed = onLaw.filter(({ title }) => !includesAny(title, [lawName]));

  const missing = teaches.filter(
    (matter) =>
      !lessons.some(({ description = "", title }) =>
        includesAny(`${title} ${description}`, [matter]),
      ),
  );

  return [
    numbered.length > 0 ? `Named by a part's number: ${numbered.join("; ")}.` : null,
    unnamed.length > 0
      ? `Chapters that don't name their law: ${unnamed.map(({ title }) => title).join("; ")}.`
      : null,
    missing.length > 0 ? `No lesson teaches: ${missing.join(", ")}.` : null,
  ];
}

const SITUATION_CRITERIA = {
  order: "order",
  shape: "levelFit",
  size: "granularity",
} as const satisfies Record<SituationCheck["criterion"], string>;

/** Only a whole band is a course's shape; one chapter for a skill keeps to what it was asked. */
function checkLanguageBand({
  chapters,
  expected,
  params,
}: {
  chapters: OutlineChapter[];
  expected: CourseOutlineExpected | undefined;
  params: CourseOutlineParams;
}): SituationCheck[] {
  if (!params.targetLanguage || params.exams?.length || expected?.existingBand) {
    return [];
  }

  return [
    ...checkSituations({
      opens: params.level === "beginner" && !params.taughtElsewhere?.length,
      situations: chapters.map(({ lessons = [], title }) => {
        const parts = lessons.filter((lesson) => !lesson.reading);

        return {
          lessonTexts: parts.map((lesson) => lesson.title),
          lessons: parts.length,
          level: params.level,
          name: title,
          text: title,
        };
      }),
    }),
    checkReading({ chapters, params }),
    checkScenes(chapters),
  ];
}

function checkReading({
  chapters,
  params,
}: {
  chapters: OutlineChapter[];
  params: CourseOutlineParams;
}): SituationCheck {
  const expected = Math.min(
    chapters.length,
    countReadingChapters({ ...params, before: params.chaptersBefore }),
  );

  const last = chapters.map(({ lessons = [] }) => lessons.at(-2)?.reading === true);
  const written = last.filter(Boolean).length;
  const first = last.slice(0, expected).every(Boolean);

  return {
    criterion: "order",
    problem:
      written === expected && first
        ? null
        : `${written} chapters teach reading before their scene; expected the first ${expected}.`,
  };
}

function checkScenes(chapters: OutlineChapter[]): SituationCheck {
  const open = chapters.filter(({ lessons = [] }) => !lessons.at(-1)?.scene);

  return {
    criterion: "shape",
    problem:
      open.length > 0
        ? `Chapters that don't end with their whole scene: ${open.map(({ title }) => title).join(", ")}.`
        : null,
  };
}

export const checkCourseOutlineOutput: TaskCodeChecks<CourseOutlineExpected> = ({
  output,
  testCase,
}) => {
  const { expected } = testCase;
  const params = testCase.userInput as CourseOutlineParams;
  const { chapters, kept, missing } = inspectOutline({ expected, output, params });
  const { extendSkills = [], requiredSkills = [] } = params;
  const coversSkills = requiredSkills.length + extendSkills.length > 0;
  const toolName = expected?.tool;
  const pattern = toolName ? new RegExp(toolName, "iu") : null;
  const total = Math.max(chapters.length + Number(Boolean(pattern)) + Number(coversSkills), 1);

  if (kept.length === 0) {
    const problem =
      chapters.length === 0
        ? "The output has no chapters."
        : "Production would discard every chapter in the outline.";

    return {
      blockingProblems: [problem],
      criteria: ["coverage"],
      passed: 0,
      problems: [problem],
      total,
    };
  }

  const checked = checkChapters({ chapters: kept, params });

  const found =
    !pattern ||
    kept.some((chapter) => (chapter.tools ?? []).some((tool) => pattern.test(tool.name)));

  const dropped = chapters.length - kept.length;
  const leavesSkillsOut = missing.length > 0;

  const situations = checkLanguageBand({ chapters: kept, expected, params });
  const misshapen = situations.filter(({ problem }) => problem !== null);

  const lawLessons = checkLawLessons({ chapters: kept, expected });
  const lawProblems = lawLessons.filter((problem) => problem !== null);

  const problems = [
    ...checked.problems,
    ...lawProblems,
    ...misshapen.map(({ problem }) => problem),
    dropped > 0 && `Production would discard ${dropped} of ${chapters.length} chapters.`,
    !found && `No chapter names the tool the course practices with (${toolName}).`,
    leavesSkillsOut &&
      `No chapter teaches ${missing.length} requested skill(s): ${missing.map(({ name, key }) => `${name} (${key})`).join(", ")}.`,
  ].filter((problem) => typeof problem === "string");

  return {
    criteria: [
      ...(checked.hasToolProblems || !found ? ["levelFit"] : []),
      ...(checked.hasAreaProblems || leavesSkillsOut || dropped > 0 ? ["coverage"] : []),
      ...(lawProblems.length > 0 ? ["granularity"] : []),
      ...new Set(misshapen.map(({ criterion }) => SITUATION_CRITERIA[criterion])),
    ],
    passed:
      checked.passed +
      Number(Boolean(pattern) && found) +
      Number(coversSkills && !leavesSkillsOut) +
      situations.length -
      misshapen.length +
      lawLessons.length -
      lawProblems.length,
    problems,
    total: total + situations.length + lawLessons.length,
  };
};
