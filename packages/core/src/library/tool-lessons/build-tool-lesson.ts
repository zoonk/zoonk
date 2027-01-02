import "server-only";
import { type LessonEnding } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type ToolCase, type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import { type ContentStage } from "@zoonk/db/enums";
import { findMarkdownTables } from "@zoonk/utils/markdown-table";
import { z } from "zod";
import { getActivityTemplate } from "../activities/activity-templates";
import { isSandboxLanguage } from "../activities/programs/program-languages";
import { verifyActivityPrograms } from "../activities/programs/verify-activity-programs";
import {
  checkExamQuestions,
  checkNewNames,
  checkRow,
  checkStart,
  checkWrittenQuestions,
} from "../drawings/check-lesson-words";
import { type DrawnLessonProblems, type Notes, createNotes } from "../drawings/drawn-lesson-notes";
import { toExamQuestions, toWrittenQuestions } from "../drawings/drawn-questions";
import { screenProblems } from "../drawings/screen-problems";
import {
  type DrawnScreenToSave,
  toExplanation,
  toOpeningScreens,
} from "../drawings/to-drawn-screens";
import { wordsOfDrawn } from "../drawings/words-of-drawn";
import { isShownTool, toShownContent } from "./_utils/shown-tool";
import { toToolTry } from "./_utils/tool-try";
import { getProblemField } from "./lesson-tools";

export type BuiltLesson = { problems: DrawnLessonProblems; screens: DrawnScreenToSave[] };

type Building = {
  icons: ReadonlySet<string>;
  lesson: ToolLesson;
  notes: Notes;
  tool: string | null;
};

/** A screen that only tells: its text, with pictures side by side when they say it better. */
function toTold({
  ideaIndex,
  told: { picture, rows = [], text, title },
}: {
  ideaIndex: number;
  told: Pick<ToolCase, "picture" | "rows" | "text" | "title">;
}): DrawnScreenToSave {
  return rows.length > 0
    ? toExplanation({ drawn: { kind: "uses", rows, text }, ideaIndex, title })
    : {
        content: { ...(picture && { image: picture }), text, title },
        ideaIndex,
        kind: "explanation",
      };
}

function checkTold(
  { rows = [], text, title }: Pick<ToolCase, "rows" | "text" | "title">,
  { icons, notes, where }: Pick<Building, "icons" | "notes"> & { where: string },
): void {
  notes.fits(`${where}.title`, title, "title");
  notes.fits(`${where}.text`, text, "opening");
  checkNewNames(where, text, notes);
  checkRow({ icons, notes, pictures: rows, where: `${where}.rows` });

  if (rows.length > 0 && findMarkdownTables(text).length > 0) {
    notes.hint(where, "a table and `rows` don't fit one phone screen together: keep one of them");
  }
}

async function buildCase(
  { icons, lesson: { ideas, tables }, notes, tool }: Building,
  one: ToolCase,
  index: number,
): Promise<DrawnScreenToSave[]> {
  const where = `cases[${String(index)}]`;
  const ideaIndex = ideas.length - 2;
  const { after, shows, text, title, word } = one;

  if (tool === null || !isShownTool(tool)) {
    checkTold(one, { icons, notes, where });
    return [toTold({ ideaIndex, told: one })];
  }

  if (!shows || !after || !word) {
    notes.note(where, "needs `shows`, `word` and `after`: the learner watches the tool do it");
    return [];
  }

  notes.fits(`${where}.title`, title, "title");
  notes.fits(`${where}.text`, text, "case");
  notes.fits(`${where}.after`, after, "after");
  notes.fits(`${where}.word`, word, "word");
  checkNewNames(where, `${text} ${after}`, notes);

  const { content, problems } = await toShownContent({ shows, tables, tool });
  problems.forEach((problem) => notes.note(`${where}.shows`, problem));

  if (!content) {
    return [];
  }

  const drawn = { after, kind: "tool" as const, ...("rhythm" in content && content), text, word };

  return [
    {
      content: { drawn, ...("explore" in content && content), text: wordsOfDrawn(drawn), title },
      ideaIndex,
      kind: "explanation",
    },
  ];
}

async function buildTries(
  { lesson: { ideas, practice, tables }, notes, tool }: Building,
  locale: string,
): Promise<DrawnScreenToSave[]> {
  if (tool === null) {
    return [];
  }

  if (practice.length === 0) {
    notes.note("practice", "is empty: they do it themselves on the tool");
  }

  const template = getActivityTemplate(tool);
  const isWholeCase = template !== null && getProblemField(template) !== null;

  const built = await Promise.all(practice.map((one) => toToolTry({ locale, one, tables, tool })));

  for (const [index, one] of practice.entries()) {
    const where = `practice[${String(index)}]`;
    notes.fits(`${where}.text`, one.text, isWholeCase ? "opening" : "tryText");
    notes.fits(`${where}.ask`, one.ask, "ask");
    notes.fits(`${where}.why`, one.why, "line");
    one.hints.forEach((hint, at) => notes.fits(`${where}.hints[${String(at)}]`, hint, "why"));

    built[index]?.broken.forEach((problem) => notes.note(where, problem));
    built[index]?.weak.forEach((problem) => notes.hint(where, problem));
  }

  const played = built.flatMap(({ content }, index) => (content ? [{ content, index }] : []));
  const programs = await verifyActivityPrograms(played.map(({ content }) => content));

  for (const [at, { index }] of played.entries()) {
    programs[at]?.forEach(({ message, path }) =>
      notes.note(`practice[${String(index)}]`, `${path}: ${message}`),
    );
  }

  return played.map(({ content }) => ({ content, ideaIndex: ideas.length - 1, kind: "activity" }));
}

function checkQuestions(
  questions: ToolLesson["tries"],
  { fits, note }: Notes,
  nameOf: (index: number) => string,
): void {
  for (const [index, { answers, ask, text }] of questions.entries()) {
    const where = nameOf(index);
    fits(`${where}.text`, text, "opening");
    fits(`${where}.ask`, ask, "ask");
    answers.forEach(({ why }, at) => fits(`${where}.answers[${String(at)}].why`, why, "why"));

    if (answers.filter(({ right }) => right).length !== 1) {
      note(`${where}.answers`, "needs exactly one right answer");
    }
  }
}

/** Questions take the place of a tool that isn't there. */
function buildQuestionTries({ lesson: { ideas, tries }, notes, tool }: Building) {
  if (tool !== null) {
    return [];
  }

  if (tries.length === 0) {
    notes.note("tries", "is empty: they decide something with the idea");
  }

  checkQuestions(tries, notes, (index) => `tries[${String(index)}]`);

  return toExamQuestions({ questions: tries }).map((screen): DrawnScreenToSave => ({
    ...screen,
    ideaIndex: ideas.length - 1,
  }));
}

function buildEnding(
  { lesson: { question, questions, written }, notes }: Building,
  ending: LessonEnding,
): DrawnScreenToSave[] {
  switch (ending) {
    case "choices":
      checkExamQuestions({ questions }, notes);
      return toExamQuestions({ questions });
    case "endings":
      if (!question) {
        notes.note("question", "is missing");
        return [];
      }

      checkQuestions([question], notes, () => "question");
      return toExamQuestions({ questions: [question] });
    case "written":
      checkWrittenQuestions({ written }, notes);
      return toWrittenQuestions({ written });
    default:
      return ending satisfies never;
  }
}

const programSchema = z.object({ language: z.string() });

/** A program our servers would run leaves a school's lesson, so it's written again before any runs. */
function hasServerPrograms({ lesson: { cases, practice }, notes }: Building): boolean {
  const programs = [
    ...cases.map(({ shows }, index) => ({ made: shows, where: `cases[${String(index)}]` })),
    ...practice.map(({ fields }, index) => ({ made: fields, where: `practice[${String(index)}]` })),
  ];

  for (const { made, where } of programs) {
    const { data } = programSchema.safeParse(made);

    if (data && isSandboxLanguage(data.language)) {
      notes.note(where, `is a program in ${data.language}, which doesn't run at a school`);
    }
  }

  return notes.problems.broken.length > 0;
}

/**
 * A written lesson on a tool as the screens it saves, and what code finds in it: every program,
 * query and sound in it really runs before anyone reads it.
 */
export async function buildToolLesson({
  ending,
  forSchool = false,
  icons,
  language,
  lesson,
  stage,
  tool,
}: {
  ending: LessonEnding;
  forSchool?: boolean;
  icons: ReadonlySet<string>;
  language: string;
  lesson: ToolLesson;
  stage?: ContentStage | null;
  /** Null when questions take its place. */
  tool: string | null;
}): Promise<BuiltLesson> {
  const notes = createNotes({ language, stage });
  const building = { icons, lesson, notes, tool };

  if (forSchool && hasServerPrograms(building)) {
    return { problems: notes.problems, screens: [] };
  }

  checkStart(lesson, { icons, notes });
  notes.fits("map.what", lesson.map.what, "what");

  lesson.first.forEach((told, index) =>
    checkTold(told, { icons, notes, where: `first[${String(index)}]` }),
  );

  const [cases, tries] = await Promise.all([
    Promise.all(lesson.cases.map((one, index) => buildCase(building, one, index))),
    buildTries(building, language),
  ]);

  const screens = [
    ...toOpeningScreens(lesson),
    ...lesson.first.map((told) => toTold({ ideaIndex: 1, told })),
    ...cases.flat(),
    ...tries,
    ...buildQuestionTries(building),
    ...buildEnding(building, ending),
  ];

  // Each try went through its activity's own validator already.
  screenProblems(screens.filter(({ kind }) => kind !== "activity")).forEach((problem) =>
    notes.note("the lesson", problem),
  );

  return { problems: notes.problems, screens };
}
