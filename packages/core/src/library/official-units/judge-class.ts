import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type SolvableItem, solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { reviewSchoolClass } from "@zoonk/ai/tasks/schools/review-school-class";
import {
  findAtHomeProblems,
  findClassProblems,
  findLateParts,
  findLongTexts,
  findQuestionsProblems,
  findSizeWords,
} from "@zoonk/ai/tasks/schools/school-class-checks";
import { type CheckQuestion } from "@zoonk/ai/tasks/schools/school-class-schema";
import { findKeyMismatch } from "../items/key-mismatch";
import { findCopiedRuns, listOfficialTexts } from "../sources/copied-words";
import { type ClassInput, toClassContext } from "./class-context";
import { type DraftedClass } from "./class-draft";
import { describeSetup, listClassTexts, listStudentPieces, withoutHeard } from "./class-texts";
import { type PlanFinding, type TaughtProof } from "./school-unit-contract";
import { type Swapped, swapWords } from "./swap-words";

type Judged = { draft: DraftedClass; input: ClassInput };

/** `earlier`: what the last reading found, when the draft was fixed for it. */
type Read = Judged & { earlier?: readonly PlanFinding[] };

/** What code can tell: the class holds together, and none of it repeats its sources. */
export function checkClass({ draft, input }: Judged): PlanFinding[] {
  const { minutes, stage } = input.unit;
  const { atHome, plan, questions } = draft;

  const problems = [
    ...findClassProblems({ minutes, plan }),
    ...findQuestionsProblems({ partCount: input.parts.length, questions, stage }),
    ...findAtHomeProblems(atHome),
  ];

  const sources = listOfficialTexts(
    input.unit.items.filter(({ code }) => code === input.code),
    input.sources,
  );

  const copied = listClassTexts(draft).flatMap(({ piece, text }) =>
    findCopiedRuns({ sources, text }).map((run) => ({
      piece,
      problem: `Copies its source word for word: "${run}". Say it in your own words.`,
    })),
  );

  const found = [...problems, ...copied].map((problem) => ({
    ...problem,
    reviewer: "code" as const,
    stops: true,
    swap: null,
  }));

  // Worth writing again once, and never a reason to keep a good class from its teacher.
  const better = [
    ...[...findLongTexts(plan), ...findSizeWords(plan)].map((problem) => ({
      piece: "plan" as const,
      problem,
    })),
    ...findLateParts(questions).map((problem) => ({ piece: "worksheet" as const, problem })),
  ].map((problem) => ({ ...problem, reviewer: "code" as const, stops: false, swap: null }));

  return [...found, ...better];
}

function countStops(judged: Judged): number {
  return checkClass(judged).filter(({ stops }) => stops).length;
}

/** A reader's words go in by the same rules as the writer's: ones that break one leave the class as it was. */
export function swapCheckedWords({
  draft,
  findings,
  input,
}: Judged & { findings: readonly PlanFinding[] }): Swapped<DraftedClass, PlanFinding> {
  return swapWords({
    draft,
    findings,
    keeps: ({ after, before }) =>
      countStops({ draft: after, input }) <= countStops({ draft: before, input }),
  });
}

function toSolvable(question: CheckQuestion): SolvableItem {
  return {
    context: describeSetup(question) || null,
    difficulty: "medium",
    fixedOrder: true,
    format: "multipleChoice",
    image: null,
    options: question.options.map(({ isCorrect, shows, text }) => ({
      isCorrect,
      misconception: null,
      reason: shows,
      text,
    })),
    question: question.question,
    visual: null,
  };
}

/** The room answers the quick check together, so its key is solved again by a model that can't see it. */
export async function solveCheck({ draft, input }: Judged): Promise<PlanFinding[]> {
  const items = draft.questions.check.map((question) => toSolvable(question));

  const { data } = await solveItems({
    analytics: { ...input.unit.analytics, contentScope: "shared" },
    items,
    serviceTier: chooseServiceTier({ wait: "later" }),
  });

  return items.flatMap((item, index) => {
    const solution = data.solutions[index];
    const mismatch = solution ? findKeyMismatch({ item, solution }) : "The solver skipped it.";

    return mismatch
      ? [
          {
            piece: "check" as const,
            problem: `Question ${index + 1}: ${mismatch}`,
            reviewer: "solver" as const,
            stops: true,
            swap: null,
          },
        ]
      : [];
  });
}

function toSwap({
  quote,
  replacement,
}: {
  quote: string;
  replacement: string | null;
}): PlanFinding["swap"] {
  return replacement === null ? null : { from: withoutHeard(quote), to: withoutHeard(replacement) };
}

type TeacherReading = { findings: PlanFinding[]; proofs: TaughtProof[] };

/** A teacher's reading of the class, and their answer on each piece of the item it's for. */
export async function readClassAsTeacher(read: Read): Promise<TeacherReading> {
  const { draft, input } = read;

  const { data, provenance } = await reviewSchoolClass({
    ...toClassContext(input),
    atHome: draft.atHome,
    earlier: read.earlier?.map(({ problem }) => problem),
    plan: draft.plan,
    questions: draft.questions,
  });

  const findings = data.problems.map(
    ({ fix, piece, problem, quote, replacement, stops, where }) => ({
      piece,
      problem: `${where}, "${quote}": ${problem} Fix: ${fix}`,
      reviewer: "teacher" as const,
      stops,
      swap: toSwap({ quote, replacement }),
    }),
  );

  const answers = input.parts.map((part, index) => ({
    part,
    review: data.parts.find((entry) => entry.part === index + 1),
  }));

  // What only the class can teach has nowhere else to be learned.
  const undone = answers
    .filter(({ part, review }) => part.inClass && !review?.isTaught)
    .map(({ part, review }) => ({
      piece: "plan" as const,
      problem: `Students don't do "${part.asks}": ${review?.evidence ?? "no step was named for it"}. Make them do it in a step.`,
      reviewer: "teacher" as const,
      stops: true,
      swap: null,
    }));

  return {
    findings: [...findings, ...undone],
    proofs: answers.map(({ part: { asks, code }, review }) => ({
      asks,
      code,
      isTaught: Boolean(review?.isTaught),
      lessonId: null,
      model: provenance.model,
    })),
  };
}

/**
 * Once, on the first draft: a tired student finds one more hard word in any text, so a second reading
 * never ends. The teacher reads what the fix changed.
 */
export async function readClassAsStudent({ draft, input }: Judged): Promise<PlanFinding[]> {
  const pieces = listStudentPieces(draft);
  const { analytics, language, stage } = toClassContext(input);

  const { data } = await readAsStudent({
    analytics,
    language,
    pieces: pieces.map(({ text }) => text),
    stage,
  });

  return data.problems.flatMap(({ fix, problem, quote, replacement, stops, where }) => {
    const heard = pieces[where - 1];

    return heard
      ? [
          {
            piece: heard.piece,
            problem: `"${quote}": ${problem} Fix: ${fix}`,
            reviewer: "student" as const,
            stops,
            swap: toSwap({ quote, replacement }),
          },
        ]
      : [];
  });
}
