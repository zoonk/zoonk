import "server-only";
import { db } from "@zoonk/db";
import { getLessonGenerationStates } from "../library/generation/lesson-generation-state";
import { type PathItem } from "../plans/path/path-item";
import { isPathLesson } from "../plans/path/path-stages";
import { type Stage, listStages } from "../plans/path/stages";
import { prepareBank } from "../skill-tests/prepare-bank";
import { findBlockPlace, findCurrentBlock } from "../stops/_utils/current-block";
import { getDueLongTask } from "../stops/_utils/due-long-task";
import { type PathFacts, countStudied, loadPathFacts } from "../stops/_utils/path-facts";
import { getLearnerTier } from "./learner-lookahead";
import {
  NOTHING_TO_PREPARE,
  type SessionPreparation,
  filterUnwritten,
  hasPersonalLayer,
} from "./session-preparation";

/**
 * Ready past the one being studied, into the next stage when this one runs out. A lesson is written
 * well before a learner reaches the one after next, so two are in time. One further ahead is paid
 * for whether or not the learner gets there.
 */
const LESSONS_AHEAD = 2;

const OUTLINED_STAGES_AHEAD = 2;

/** The one being studied and the one after it. */
const COMPANY_LESSONS = 2;

export type GoalPreparation = SessionPreparation & {
  mockAhead: boolean;
  /** Written or not, the lessons a learner sees named and pictured now or soon. */
  shownLessonIds: string[];
  testBank?: NonNullable<Awaited<ReturnType<typeof prepareBank>>>;
};

const NOTHING_AHEAD: GoalPreparation = {
  ...NOTHING_TO_PREPARE,
  mockAhead: false,
  shownLessonIds: [],
};

const isTodo = (item: PathItem) => item.status === "todo";

function listStagesLeft(facts: PathFacts): Stage<PathItem>[] {
  const current = findCurrentBlock(facts);
  const first = current.kind === "finished" ? null : findBlockPlace(facts.items, current.next.key);
  const stages = listStages(facts.items);
  const start = stages.findIndex(({ lessons }) => lessons[0]?.key === first?.stage.lessons[0]?.key);

  return start === -1
    ? []
    : stages
        .slice(start)
        .filter(({ lessons }, index) => index === 0 || lessons.some((item) => isTodo(item)));
}

function listUnoutlinedSkills(lessons: readonly PathItem[]): string[] {
  return lessons.flatMap((item) =>
    isTodo(item) && !item.lessonId && item.skillId ? [item.skillId] : [],
  );
}

/** This stage's lessons, which a learner opens in any order, and the ones ahead. Each start asks again. */
function listNextLessons({
  facts,
  stage,
}: {
  facts: PathFacts;
  stage: Stage<PathItem> | undefined;
}): PathItem[] {
  const started = new Set(facts.active.flatMap(({ payload }) => payload.planItemId ?? []));
  const left = facts.items.filter((item) => isPathLesson(item) && isTodo(item));
  const ahead = left.filter((item) => !(item.id && started.has(item.id)));
  const last = ahead[LESSONS_AHEAD - 1];
  const reached = last ? left.indexOf(last) + 1 : left.length;

  return left.slice(0, Math.max(reached, stage?.lessons.filter(isTodo).length ?? 0));
}

function isMockAhead({ facts, stage }: { facts: PathFacts; stage: Stage<PathItem> }): boolean {
  if (!facts.longTask || findCurrentBlock(facts).kind === "longTask") {
    return false;
  }

  const studied = countStudied(facts.items) + stage.lessons.filter(isTodo).length;
  return getDueLongTask({ ...facts.longTask, studied }) === "mock";
}

/**
 * A company's plan is short and each lesson is paid for once, so only the lesson after the one being
 * studied is written ahead, never one nobody may reach. A guest gets the one they're about to start.
 */
async function prepareCompanyPlan({
  facts,
  guest,
}: {
  facts: PathFacts;
  guest: boolean;
}): Promise<GoalPreparation> {
  const left = facts.items.filter((item) => item.kind === "lesson" && isTodo(item));
  const next = left.slice(0, COMPANY_LESSONS);
  const states = await getLessonGenerationStates(next.flatMap((item) => item.lessonId ?? []));
  const isWritten = states.get(next[0]?.lessonId ?? "")?.status === "ready";
  const reached = isWritten || countStudied(facts.items) > 0 ? next : next.slice(0, 1);

  const lessons = reached.filter((item) => !item.facts?.firstStop);
  const planned = (guest ? lessons.slice(0, 1) : lessons).flatMap((item) => item.lessonId ?? []);

  return {
    ...NOTHING_AHEAD,
    lessonIds: guest ? planned : filterUnwritten({ lessonIds: planned, states }),
    plannedLessonIds: planned,
    shownLessonIds: next.flatMap((item) => item.lessonId ?? []),
  };
}

/**
 * What a goal needs written so that a learner rarely meets a wait: the next lessons, the topics to
 * outline for this stage and the next two, and a mock's paper when one comes next. A guest gets the
 * one lesson they're about to start. Workflow bridge: ids must come from preparation access.
 */
export async function listGoalPreparation({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<GoalPreparation> {
  const [goal, tier] = await Promise.all([
    db.query.goals.findFirst({ where: { id: goalId, userId } }),
    getLearnerTier({ goalId, userId }),
  ]);

  const facts = goal?.status === "active" ? await loadPathFacts({ goal, now: new Date() }) : null;

  if (!goal || !facts) {
    return NOTHING_AHEAD;
  }

  const guest = tier === "guest";

  if (goal.organizationId) {
    return prepareCompanyPlan({ facts, guest });
  }

  const [current, ...following] = listStagesLeft(facts);
  const ahead = guest ? [] : following.slice(0, OUTLINED_STAGES_AHEAD);
  const next = listNextLessons({ facts, stage: current }).slice(0, guest ? 1 : undefined);
  const shown = [current, ...ahead].flatMap((stage) => stage?.lessons ?? []);
  const plannedLessonIds = [...new Set(next.flatMap((item) => item.lessonId ?? []))];

  const [states, bank] = await Promise.all([
    getLessonGenerationStates(plannedLessonIds),
    guest ? null : prepareBank(goal, facts.items),
  ]);

  return {
    ...(bank && { testBank: bank }),
    forExam: goal.kind === "exam",
    // A guest's next lesson goes through its request, which can also retry a failed run.
    lessonIds: guest ? plannedLessonIds : filterUnwritten({ lessonIds: plannedLessonIds, states }),
    mockAhead: !guest && current !== undefined && isMockAhead({ facts, stage: current }),
    personalized:
      !guest && plannedLessonIds.length > 0 && (await hasPersonalLayer({ goal, userId })),
    plannedLessonIds,
    shownLessonIds: shown.flatMap((item) => item.lessonId ?? []),
    standInSkillIds: [...new Set(listUnoutlinedSkills(shown))],
  };
}
