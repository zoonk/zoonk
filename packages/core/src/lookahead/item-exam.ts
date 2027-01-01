import "server-only";
import { type Goal, db } from "@zoonk/db";
import { formatExamName } from "../exams/exam-name";
import { toListeningExam } from "../exams/listening/listening-exam";
import { getListeningSkillIds } from "../exams/listening/listening-skills";
import { type MockQuickChoice } from "../exams/mocks/mock-format-mix";
import { toExamIdentity } from "../library/curriculum/shared-graph-prompt";
import {
  getExamChoiceFormat,
  getExamChoiceFormats,
  getExamFormats,
} from "../library/exams/exam-choice-format";
import { WITH_EXAM, toExamReading } from "../library/exams/exam-reading";
import { describeFormat } from "../library/exams/format-style";
import { type NoticeFormats } from "../library/exams/notice-formats";
import { readGoalExamFormats } from "../library/exams/short-answers";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
  toLearnerBlueprint,
} from "../library/exams/words/learner-exam";
import { parsePlanGraph } from "../plans/path/plan-state";

export async function readItemExamPlan(goalId: string) {
  const goal = await db.query.goals.findFirst({
    columns: { kind: true, language: true, targetLanguage: true },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM }, plan: { columns: { graph: true } } },
  });

  if (goal?.kind !== "exam" || !goal.examBlueprint) {
    return null;
  }

  const graph = parsePlanGraph(goal.plan?.graph);
  const firstRound = Math.min(...graph.skills.map((skill) => skill.round));

  const blueprint = await toLearnerBlueprint({
    blueprint: toExamReading(goal.examBlueprint),
    language: goal.language,
    wording: "store",
  });

  const listening = getListeningSkillIds({
    exam: toListeningExam({ ...goal, examBlueprint: blueprint }),
    graph,
  });

  return { blueprint, firstRound, graph, listening };
}

export type PlacementItemExam = {
  /** Null until the exam blueprint is linked. */
  blueprintId: string | null;
  /** Null for a notice read before its exam was named: only what onboarding understood names it. */
  name: string | null;
  /** Null when the notice does not specify an option count. */
  optionCount: number | null;
  /** Quoted past-paper examples; omitted when the picker does not load them. */
  pastQuestions?: string[];
  style: string;
};

/** One of the exam's one-pick formats a mock writes, in its own shape instead of the widest one's. */
export type PlacementChoice = MockQuickChoice & { style: string | null };

function toExamStyle({
  formats,
  scoring,
}: {
  formats: NoticeFormats["formats"];
  scoring: string | undefined;
}): string {
  return [...formats.map((format) => describeFormat(format)), scoring].filter(Boolean).join(" ");
}

function toOptionCount(formats: NoticeFormats): number | null {
  const choice = getExamChoiceFormat(formats);
  return choice?.kind === "multipleChoice" ? choice.options : null;
}

export function toItemExam(blueprint: LearnerExamBlueprint): PlacementItemExam & { name: string } {
  const { structure } = readLearnerExamContent(blueprint);

  return {
    blueprintId: blueprint.id,
    name: formatExamName(blueprint),
    optionCount: toOptionCount(structure),
    style: toExamStyle({
      formats: getExamFormats(structure),
      scoring: structure.mock?.scoring.description,
    }),
  };
}

function toNoticeItemExam({ formats, name }: { formats: NoticeFormats; name: string | null }) {
  return {
    blueprintId: null,
    name,
    optionCount: toOptionCount(formats),
    style: toExamStyle({ formats: getExamFormats(formats), scoring: undefined }),
  };
}

export function getGoalItemExam(
  goal: Pick<Goal, "details" | "kind"> & { examBlueprint: LearnerExamBlueprint | null },
): { exam: PlacementItemExam | null; formats: NoticeFormats | null } {
  const blueprint = goal.examBlueprint;
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;
  const formats = readGoalExamFormats({ goal, structure });

  if (blueprint) {
    return { exam: goal.kind === "exam" ? toItemExam(blueprint) : null, formats };
  }

  const name = toExamIdentity({ details: goal.details, exams: [] });

  return { exam: formats ? toNoticeItemExam({ formats, name }) : null, formats };
}

/** With a `choice`, the questions take that format's shape, and only questions in it count. */
export function getPickingExam({
  choice,
  goal,
}: {
  choice?: PlacementChoice;
  goal: Parameters<typeof getGoalItemExam>[0] | null;
}) {
  const { exam, formats } = goal ? getGoalItemExam(goal) : { exam: null, formats: null };

  if (!choice) {
    return { choices: getExamChoiceFormats(exam ? formats : null), exam, formats };
  }

  return {
    choices: [choice],
    exam: exam && {
      ...exam,
      optionCount: choice.options ?? exam.optionCount,
      style: choice.style ?? exam.style,
    },
    formats,
  };
}
