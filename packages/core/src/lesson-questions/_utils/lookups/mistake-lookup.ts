import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal, prisma } from "@zoonk/db";
import { getMistakeSkillIds, loadGoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { visibleMistakeWhere } from "../../../mistakes/_utils/visible-mistake";
import { readMistakeSnapshot } from "../../../mistakes/mistake-snapshot";
import { getSkillArea } from "../../../plans/path/graph-areas";
import { toIsoDate } from "../../../plans/path/plan-date";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { matchesArea, matchesQuery } from "./lookup-text";

const MAX_MISTAKES = 8;

/** Query searches cover only the latest 200 mistakes. */
const SEARCHED_MISTAKES = 200;

const MAX_TEXT = 300;

function shorten(text: string | null | undefined): string | null {
  return text ? text.slice(0, MAX_TEXT) : null;
}

async function loadAreaSkillIds({ area, goal }: { area: string; goal: Goal }) {
  const plan = await prisma.plan.findUnique({
    select: { graph: true },
    where: { goalId: goal.id },
  });

  const graph = parsePlanGraph(plan?.graph ?? {});

  return new Set(
    graph.skills
      .filter((skill) => matchesArea({ area, names: [getSkillArea({ graph, skill })] }))
      .map((skill) => skill.skillId),
  );
}

async function loadSkillIds({ area, goal }: { area: string | null; goal: Goal }) {
  const [plan, areaSkillIds] = await Promise.all([
    loadGoalPlan(goal.id),
    area ? loadAreaSkillIds({ area, goal }) : null,
  ]);

  return getMistakeSkillIds(
    areaSkillIds
      ? plan.skills.filter((skill) =>
          [skill.id, ...skill.memberSkillIds].some((id) => areaSkillIds.has(id)),
        )
      : plan.skills,
  );
}

/** Includes open and fixed mistakes newest first, using their recorded question and answers. */
export async function lookUpMistakes({
  area,
  goal,
  query,
}: {
  area: string | null;
  goal: Goal;
  query: string | null;
}): Promise<GoalTutorLookUpResult> {
  const skillIds = await loadSkillIds({ area, goal });

  const rows = await prisma.mistake.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      cause: true,
      createdAt: true,
      skill: { select: { name: true } },
      snapshot: true,
      status: true,
    },
    take: SEARCHED_MISTAKES,
    where: { ...visibleMistakeWhere, skillId: { in: skillIds }, userId: goal.userId },
  });

  const mistakes = rows
    .map((row) => ({ ...row, snapshot: readMistakeSnapshot(row.snapshot) }))
    .filter(
      (row) =>
        !query ||
        matchesQuery({ query, text: `${row.skill?.name ?? ""} ${row.snapshot.question ?? ""}` }),
    );

  if (mistakes.length === 0) {
    return { status: "notFound", what: "mistakes" };
  }

  const shown = mistakes.slice(0, MAX_MISTAKES);

  return {
    mistakes: shown.map((row) => ({
      answer: shorten(row.snapshot.answer),
      cause: row.cause,
      correctAnswer: shorten(row.snapshot.correctAnswer),
      date: toIsoDate(row.createdAt),
      question: shorten(row.snapshot.question) ?? "",
      skill: row.skill?.name ?? null,
      status: row.status,
    })),
    moreMistakes: mistakes.length - shown.length,
    status: "found",
    what: "mistakes",
  };
}
