import "server-only";
import { type Mistake, type MistakeCause, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../cache/tags";
import { readExamPicks } from "../exams/choices/exam-choices";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { readSavedPlan } from "../learner/facts/saved-plan";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { readLearnerExamBlueprint } from "../library/exams/read-exam-blueprint";
import { type TrueFalseLabels, getTrueFalseLabels } from "../library/exams/true-false-labels";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { getSession } from "../users/get-session";
import { getScopeSkillIds } from "./_utils/mistake-scope";
import { getMistakeLanguage, mistakeLearnerText } from "./_utils/mistake-script";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakeAvailability, type MistakeListInput } from "./contract";
import { loadMistakePracticeAvailability } from "./mistake-availability";
import { type MistakeLesson, findMistakeLessons, getMistakeLessonPlace } from "./mistake-lessons";
import { type MistakeSnapshot, toMistakeSnapshotView } from "./mistake-snapshot";

type MistakeEntry = Pick<
  Mistake,
  "cause" | "createdAt" | "fixedAt" | "id" | "itemId" | "status"
> & {
  lesson: MistakeLesson | null;
  practiceAvailable: boolean;
  skill: { id: string; name: string } | null;
  snapshot: MistakeSnapshot;
};

/** Counts precede cause/status filtering. */
type MistakeCounts = {
  byCause: Record<MistakeCause | "unsorted", number>;
  fixed: number;
  open: number;
};

export type CurrentUserMistakes =
  | {
      availability: MistakeAvailability;
      counts: MistakeCounts;
      hasMore: boolean;
      mistakes: MistakeEntry[];
      status: "ready";
      trueFalseLabels: TrueFalseLabels;
    }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function countMistakes(where: {
  skillId?: { in: string[] };
  userId: string;
}): Promise<MistakeCounts> {
  const groups = await prisma.mistake.groupBy({
    _count: { id: true },
    by: ["cause", "status"],
    where: { ...visibleMistakeWhere, ...where },
  });

  const sum = (match: (group: (typeof groups)[number]) => boolean) =>
    groups.filter((group) => match(group)).reduce((total, group) => total + group._count.id, 0);

  return {
    byCause: {
      gap: sum((group) => group.cause === "gap"),
      guess: sum((group) => group.cause === "guess"),
      misread: sum((group) => group.cause === "misread"),
      time: sum((group) => group.cause === "time"),
      trap: sum((group) => group.cause === "trap"),
      unsorted: sum((group) => group.cause === null),
    },
    fixed: sum((group) => group.status === "fixed"),
    open: sum((group) => group.status === "open"),
  };
}

export async function listCurrentUserMistakes(
  input: MistakeListInput,
): Promise<CurrentUserMistakes> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  cacheTag(getLearnerModelCacheTag(userId));

  const owned = input.goalId ? await getOwnedGoal(input.goalId) : null;

  if (owned && owned.status !== "ready") {
    return owned;
  }

  const goal = owned?.status === "ready" ? owned.goal : null;

  const [skillIds, blueprint, savedPlan] = await Promise.all([
    getScopeSkillIds(input),
    goal?.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
    goal?.examBlueprintId ? readSavedPlan(userId, goal.id) : null,
  ]);

  const scope = { userId, ...(skillIds ? { skillId: { in: skillIds } } : {}) };

  const [rows, counts, structure, practiceAvailability] = await Promise.all([
    prisma.mistake.findMany({
      include: {
        skill: { select: { id: true, name: true } },
        step: { select: { lessonId: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: input.offset,
      take: input.limit + 1,
      where: { ...visibleMistakeWhere, ...scope, cause: input.cause, status: input.status },
    }),
    countMistakes(scope),
    goal ? loadExamStructure(goal, { blueprint, picks: readExamPicks(savedPlan?.settings) }) : null,
    loadMistakePracticeAvailability({ goalId: input.goalId, skillId: input.skillId, userId }),
  ]);

  const page = rows.slice(0, input.limit);

  const lessons = await findMistakeLessons({
    places: page.map((row) => getMistakeLessonPlace(row)),
    userId,
  });

  return {
    availability: practiceAvailability.availability,
    counts,
    hasMore: rows.length > input.limit,
    mistakes: await Promise.all(
      page.map((row) =>
        inLearnerScript(
          {
            cause: row.cause,
            createdAt: row.createdAt,
            fixedAt: row.fixedAt,
            id: row.id,
            itemId: row.itemId,
            lesson: lessons.get(row.id) ?? null,
            practiceAvailable: practiceAvailability.readyIds.has(row.id),
            skill: row.skill,
            snapshot: toMistakeSnapshotView(row.snapshot),
            status: row.status,
          },
          {
            language: getMistakeLanguage({ goal, snapshot: row.snapshot }),
            learnerText: mistakeLearnerText,
            userId,
          },
        ),
      ),
    ),
    status: "ready",
    trueFalseLabels: getTrueFalseLabels(structure),
  };
}
