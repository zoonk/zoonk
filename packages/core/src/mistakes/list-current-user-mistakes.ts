import "server-only";
import { type Mistake, type MistakeCause, count, db, desc, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag, io } from "next/cache";
import { getLearnerModelCacheTag } from "../cache/tags";
import {
  findNextRule,
  loadMistakeRules,
  toMistakeRuleView,
} from "../language/patterns/mistake-rules";
import { type MistakeRule } from "../language/patterns/pattern-contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { type TrueFalseLabels, getTrueFalseLabels } from "../library/exams/true-false-labels";
import { QUESTION_CAP } from "../sessions/question-cap";
import { getScopeSkillIds, readMistakeStructure, scopedMistakes } from "./_utils/mistake-scope";
import { getMistakeLanguage, mistakeLearnerText } from "./_utils/mistake-script";
import { openPracticeRound, roundSteps } from "./_utils/practice-round";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakeAvailability, type MistakeListInput } from "./contract";
import { getPracticeTimeZone, loadMistakePracticeAvailability } from "./mistake-availability";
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
  unavailable: number;
};

export type CurrentUserMistakes =
  | {
      availability: MistakeAvailability;
      counts: MistakeCounts;
      hasMore: boolean;
      mistakes: MistakeEntry[];
      /** What several of these mistakes have in common, newest first. */
      rules: MistakeRule[];
      status: "ready";
      trueFalseLabels: TrueFalseLabels;
    }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** A call's mistakes are on no skill, so the call they were said in names them. */
function toTopic({
  conversation,
  skill,
}: {
  conversation: { id: string; titleSnapshot: string } | null;
  skill: MistakeEntry["skill"];
}): MistakeEntry["skill"] {
  return skill ?? (conversation && { id: conversation.id, name: conversation.titleSnapshot });
}

async function countMistakes(where: ReturnType<typeof scopedMistakes>) {
  const groups = await db
    .select({ cause: tables.mistakes.cause, count: count(), status: tables.mistakes.status })
    .from(tables.mistakes)
    .where(matching.mistakes({ ...visibleMistakeWhere, ...where }))
    .groupBy(tables.mistakes.cause, tables.mistakes.status);

  const sum = (match: (group: (typeof groups)[number]) => boolean) =>
    groups.filter((group) => match(group)).reduce((total, group) => total + group.count, 0);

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

  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;
  cacheTag(getLearnerModelCacheTag(userId));

  const owned = input.goalId ? await getOwnedGoal(input.goalId) : null;

  if (owned && owned.status !== "ready") {
    return owned;
  }

  const goal = owned?.status === "ready" ? owned.goal : null;

  if (learner.organizationId && !goal) {
    return { status: "notFound" };
  }

  await io();

  const [skillIds, structure, readyIds, timeZone] = await Promise.all([
    getScopeSkillIds({ goalId: input.goalId, userId }),
    readMistakeStructure(goal),
    loadMistakePracticeAvailability({ goalId: input.goalId, skillId: input.skillId, userId }),
    getPracticeTimeZone({ goal, timeZone: input.timeZone, userId }),
  ]);

  const scope = scopedMistakes({ goal, learner, skillIds, topicId: input.skillId });

  const filter = filterMistakes(input.status, readyIds);

  const [rows, round, counts] = await Promise.all([
    db.query.mistakes.findMany({
      limit: input.limit + 1,
      offset: input.offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        ...visibleMistakeWhere,
        ...scope,
        ...(input.cause && { cause: input.cause }),
        ...filter,
      },
      with: {
        conversation: { columns: { id: true, titleSnapshot: true } },
        skill: { columns: { id: true, name: true } },
        step: { columns: { lessonId: true } },
      },
    }),
    openPracticeRound({
      input,
      localDate: getDateInTimeZone({ date: new Date(), timeZone }),
      userId,
    }),
    countMistakes(scope),
  ]);

  const unavailable = Math.max(0, counts.open - readyIds.size);

  const resume = Boolean(
    round && (roundSteps(round).length > 0 || round.mistakeIds.some((id) => readyIds.has(id))),
  );

  const page = rows.slice(0, input.limit);

  const pageIds = new Set(page.map((row) => row.id));

  const [lessons, found] = await Promise.all([
    findMistakeLessons({ places: page.map((row) => getMistakeLessonPlace(row)), userId }),
    loadMistakeRules({ mistakeIds: [...readyIds.union(pageIds)], owner: goal ?? learner }),
  ]);

  const open = found.filter((rule) => rule.mistakeIds.some((id) => readyIds.has(id)));
  const newQuestions = findNextRule(open)?.unasked.length ?? 0;

  const rules = found.flatMap((rule) => {
    const mistakeIds = rule.mistakeIds.filter((id) => pageIds.has(id));
    return mistakeIds.length > 0 ? [toMistakeRuleView({ ...rule, mistakeIds })] : [];
  });

  return {
    availability: { ready: Math.min(readyIds.size, QUESTION_CAP - newQuestions), resume },
    counts: { ...counts, open: readyIds.size, unavailable },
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
            practiceAvailable: readyIds.has(row.id),
            skill: toTopic(row),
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
    rules: await inLearnerScript(rules, {
      language: getGoalContentLanguage(goal),
      learnerText: mistakeLearnerText,
      userId,
    }),
    status: "ready",
    trueFalseLabels: getTrueFalseLabels(structure),
  };
}

function filterMistakes(status: MistakeListInput["status"], readyIds: ReadonlySet<string>) {
  if (status === "unavailable") {
    return { id: { notIn: [...readyIds] }, status: "open" as const };
  }

  if (status === "open") {
    return { id: { in: [...readyIds] }, status };
  }

  return status ? { status } : {};
}
