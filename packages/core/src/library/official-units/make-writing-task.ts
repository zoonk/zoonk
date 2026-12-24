import "server-only";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { reviewWritingTask } from "@zoonk/ai/tasks/schools/review-writing-task";
import { writeWritingTask } from "@zoonk/ai/tasks/schools/write-writing-task";
import { findWritingTaskProblems } from "@zoonk/ai/tasks/schools/writing-task-checks";
import { findCopiedRuns, listOfficialTexts } from "../sources/copied-words";
import { type Swapped, swapWords } from "./swap-words";
import { type DraftedTask, type TaskFinding, type WritingTaskInput } from "./writing-task";

type Judged = { draft: DraftedTask; input: WritingTaskInput };
type Read = Judged & { earlier?: readonly TaskFinding[] };

function toContext({ readFor, shelf, under, unit }: WritingTaskInput) {
  const { analytics, country, grade, items, language, stage, subject } = unit;
  const [item] = items;

  if (!item) {
    throw new Error("Something to write needs the item it's for");
  }

  return {
    analytics: { ...analytics, contentScope: "shared" as const },
    country,
    grade,
    item,
    language,
    readFor,
    shelf,
    stage,
    subject,
    under,
  };
}

/** Internal workflow bridge; one model call. */
export async function writeTask({
  findings = [],
  input,
  previous,
}: {
  findings?: readonly TaskFinding[];
  input: WritingTaskInput;
  previous?: DraftedTask;
}): Promise<DraftedTask> {
  const { data, provenance } = await writeWritingTask({
    ...toContext(input),
    fix: previous && {
      draft: previous.written,
      problems: findings.map(({ piece, problem }) => `${piece}: ${problem}`),
    },
  });

  return { models: [...new Set([...(previous?.models ?? []), provenance.model])], written: data };
}

/** What code can tell: it holds together, and none of it repeats the curriculum or our library. */
export function checkTask({ draft: { written }, input: { shelf, unit } }: Judged): TaskFinding[] {
  const problems = findWritingTaskProblems({
    shelfSize: shelf.length,
    stage: unit.stage,
    task: written,
  });

  const sources = [listOfficialTexts(unit.items, null), ...shelf.map(({ text }) => text)].join(
    "\n",
  );

  const copied = [
    { piece: "request" as const, text: `${written.title}\n${written.request}` },
    ...written.texts.flatMap((text) =>
      text.from === "ours" ? [{ piece: "texts" as const, text: text.text }] : [],
    ),
  ].flatMap(({ piece, text }) =>
    findCopiedRuns({ sources, text }).map((run) => ({
      piece,
      problem: `Copies its source word for word: "${run}". Say it in your own words.`,
      stops: true,
    })),
  );

  return [...problems, ...copied].map((problem) => ({
    ...problem,
    reviewer: "code" as const,
    swap: null,
  }));
}

function countStops(judged: Judged): number {
  return checkTask(judged).filter(({ stops }) => stops).length;
}

/** A reader's words go in by the same rules as the writer's. The shelf's own never change. */
export function swapTaskWords({
  draft,
  findings,
  input,
}: Judged & { findings: readonly TaskFinding[] }): Swapped<DraftedTask, TaskFinding> {
  return swapWords({
    draft,
    findings,
    keeps: ({ after, before }) =>
      countStops({ draft: after, input }) <= countStops({ draft: before, input }),
  });
}

function toSwap({
  quote,
  replacement,
}: {
  quote: string;
  replacement: string | null;
}): TaskFinding["swap"] {
  return replacement === null ? null : { from: quote, to: replacement };
}

/** A teacher's reading, and whether whoever writes it does what the item asks. */
export async function readTaskAsTeacher({ draft, earlier, input }: Read): Promise<TaskFinding[]> {
  const { data } = await reviewWritingTask({
    ...toContext(input),
    earlier: earlier?.map(({ problem }) => problem),
    written: draft.written,
  });

  const found = data.problems.map(({ fix, piece, problem, quote, replacement, stops }) => ({
    piece,
    problem: `"${quote}": ${problem} Fix: ${fix}`,
    reviewer: "teacher" as const,
    stops,
    swap: toSwap({ quote, replacement }),
  }));

  return data.isAsked
    ? found
    : [
        ...found,
        {
          piece: "request",
          problem: `Students can do what it says and skip what the item asks: ${data.evidence} Ask for it.`,
          reviewer: "teacher",
          stops: true,
          swap: null,
        },
      ];
}

/** What a student reads, in the order they get it. */
function listStudentPieces({ draft: { written }, input: { shelf } }: Judged) {
  const texts = written.texts.flatMap((text) => {
    const shown = text.from === "shelf" ? shelf[text.number - 1] : text;
    return shown ? [{ piece: "texts" as const, text: `${shown.title}\n${shown.text}` }] : [];
  });

  return [{ piece: "request" as const, text: `${written.title}\n${written.request}` }, ...texts];
}

/** Once, on the first draft: a tired student finds one more hard word in any text. */
export async function readTaskAsStudent(judged: Judged): Promise<TaskFinding[]> {
  const pieces = listStudentPieces(judged);
  const { analytics, language, stage } = toContext(judged.input);

  const { data } = await readAsStudent({
    analytics,
    language,
    pieces: pieces.map(({ text }) => text),
    stage,
  });

  return data.problems.flatMap(({ fix, problem, quote, replacement, stops, where }) => {
    const read = pieces[where - 1];

    return read
      ? [
          {
            piece: read.piece,
            problem: `"${quote}": ${problem} Fix: ${fix}`,
            reviewer: "student" as const,
            stops,
            swap: toSwap({ quote, replacement }),
          },
        ]
      : [];
  });
}
