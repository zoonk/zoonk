import "server-only";
import { changeWords } from "@zoonk/ai/tasks/drawn-lesson/answer-blocks";
import { endingOf, isForSchool } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { readToolLesson } from "@zoonk/ai/tasks/tool-lesson/read-tool-lesson";
import { type ToolLesson } from "@zoonk/ai/tasks/tool-lesson/tool-lesson-schema";
import {
  parseToolLesson,
  repairToolLesson,
  writeToolLesson,
} from "@zoonk/ai/tasks/tool-lesson/write-tool-lesson";
import { type LibraryProvenance } from "../_utils/library-rows";
import { isNearerWhole } from "../drawings/drawn-lesson-notes";
import { type LessonRun } from "../drawings/lesson-run";
import { findCopiedProblems } from "../quality/_utils/copied-problems";
import { tidyLesson } from "./_utils/tidy-lesson";
import { type BuiltLesson, buildToolLesson } from "./build-tool-lesson";
import { describeLessonTool } from "./lesson-tools";

export type ToolWords = BuiltLesson & {
  /** The answer as it is, for its repair. */
  answer: unknown;
  /** Null while the answer isn't a whole lesson. */
  lesson: ToolLesson | null;
  provenance: LibraryProvenance;
  /** What it's practiced on. Null when questions take its place. */
  tool: string | null;
};

type Making = Pick<ToolWords, "tool"> & { run: LessonRun };

/** Reads an answer as a lesson on its tool, runs what's in it and says what code finds. */
export async function checkToolWords({
  answer,
  brief,
  tool,
}: {
  answer: unknown;
  brief: LessonRun["brief"];
  tool: string | null;
}): Promise<Pick<ToolWords, "lesson" | "problems" | "screens">> {
  const parsed = parseToolLesson(answer);

  if (!parsed.lesson) {
    return { lesson: null, problems: { broken: parsed.problems, weak: [] }, screens: [] };
  }

  const lesson = tidyLesson(parsed.lesson);

  const built = await buildToolLesson({
    ending: endingOf(brief),
    forSchool: isForSchool(brief),
    icons: LIBRARY_PICTURES,
    language: brief.language,
    lesson,
    stage: brief.stage,
    tool,
  });

  const { broken, weak } = built.problems;
  const copied = findCopiedProblems({ curriculum: brief.curriculum, lesson });
  return { ...built, lesson, problems: { broken, weak: [...weak, ...copied] } };
}

async function toWords({
  answer,
  provenance,
  run,
  tool,
}: Making & Pick<ToolWords, "answer" | "provenance">): Promise<ToolWords> {
  return {
    ...(await checkToolWords({ answer, brief: run.brief, tool })),
    answer,
    provenance,
    tool,
  };
}

/** Internal workflow bridge: the whole lesson, on the tool its brief picked or on questions. */
export async function writeToolWords({ run, tool: asked }: Making): Promise<ToolWords> {
  const tool = describeLessonTool(asked, { forSchool: isForSchool(run.brief) });
  const { provenance, written } = await writeToolLesson({ ...run, tool });
  return toWords({ answer: written, provenance, run, tool: tool?.id ?? null });
}

/** Internal workflow bridge: takes a repair only when it leaves fewer problems, or adds what was missing and still plays. */
export async function repairToolWords({
  missing = [],
  run,
  words,
}: {
  /** What the lesson still has to teach, which only its reader can tell. */
  missing?: readonly string[];
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords> {
  const { answer, problems, tool } = words;

  // There's nothing to change in an answer that couldn't be read.
  if (answer === null) {
    return writeToolWords({ run, tool });
  }

  const { changes } = await repairToolLesson({
    ...run,
    problems: [...missing, ...problems.broken, ...problems.weak],
    tool: describeLessonTool(tool, { forSchool: isForSchool(run.brief) }),
    written: answer,
  });

  const repaired = await toWords({ ...words, answer: changeWords(answer, changes), run });

  const isBetter =
    missing.length > 0
      ? repaired.problems.broken.length <= words.problems.broken.length
      : isNearerWhole(repaired.problems, words.problems);

  return isBetter ? repaired : words;
}

const LISTED_SCREEN = /^(?<list>cases|first|practice|tries)\[(?<index>\d+)\]/u;

/** The lesson without the screens that don't work, when what's left still teaches it. */
export async function dropBrokenScreens({
  run,
  words,
}: {
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords | null> {
  const { lesson, problems } = words;

  if (!lesson) {
    return null;
  }

  const broken = new Set(problems.broken.map((problem) => LISTED_SCREEN.exec(problem)?.[0]));

  const keep = <TScreen>(list: string, screens: readonly TScreen[]) =>
    screens.filter((_, index) => !broken.has(`${list}[${String(index)}]`));

  const left = await toWords({
    ...words,
    answer: {
      ...lesson,
      cases: keep("cases", lesson.cases),
      practice: keep("practice", lesson.practice),
      tries: keep("tries", lesson.tries),
    },
    run,
  });

  return left.problems.broken.length === 0 ? left : null;
}

/** Internal workflow bridge: the last one to read the lesson. What it corrects goes in when it still plays. */
export async function readToolWords({
  run,
  words,
}: {
  run: LessonRun;
  words: ToolWords;
}): Promise<ToolWords> {
  const { lesson } = words;

  if (!lesson) {
    return words;
  }

  const { words: changes } = await readToolLesson({ ...run, lesson });
  const read = await toWords({ ...words, answer: changeWords(lesson, changes), run });

  return read.problems.broken.length > words.problems.broken.length ? words : read;
}
