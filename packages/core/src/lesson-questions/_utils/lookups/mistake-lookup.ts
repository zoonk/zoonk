import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal, prisma } from "@zoonk/db";
import { getMistakeSkillIds, loadGoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { visibleMistakeWhere } from "../../../mistakes/_utils/visible-mistake";
import { readMistakeSnapshot } from "../../../mistakes/mistake-snapshot";
import { loadNotebookSkillIds } from "../../../mistakes/notebook-skills";
import { toIsoDate } from "../../../plans/path/plan-date";
import { loadSyllabusMembership } from "../../../view-models/syllabus/_utils/load-syllabus";
import { matchesArea, matchesQuery } from "./lookup-text";
import { matchingSkills } from "./matching-skills";

const MAX_MISTAKES = 8;

/** Query searches cover only the latest 200 mistakes. */
const SEARCHED_MISTAKES = 200;

const MAX_TEXT = 300;

function shorten(text: string | null | undefined): string | null {
  return text ? text.slice(0, MAX_TEXT) : null;
}

async function loadAreaSkillIds({ area, goal }: { area: string; goal: Goal }) {
  const input = await loadSyllabusMembership(goal);

  return new Set(
    input
      ? matchingSkills(
          input,
          (name) => !input.skippedAreas.includes(name) && matchesArea({ area, names: [name] }),
        )
      : [],
  );
}

/** Without an area, the notebook's mistakes; with one, the plan's in that area. */
async function loadSkillIds({ area, goal }: { area: string | null; goal: Goal }) {
  if (!area) {
    return loadNotebookSkillIds({ goalId: goal.id, userId: goal.userId });
  }

  const [plan, areaSkillIds] = await Promise.all([
    loadGoalPlan(goal.id),
    loadAreaSkillIds({ area, goal }),
  ]);

  return getMistakeSkillIds(
    plan.skills.filter((skill) =>
      [skill.id, ...skill.memberSkillIds].some((id) => areaSkillIds.has(id)),
    ),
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
