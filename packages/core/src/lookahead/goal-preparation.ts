import "server-only";
import { prisma } from "@zoonk/db";
import { getLessonGenerationStates } from "../library/generation/lesson-generation-state";
import { type PathItem } from "../plans/path/path-item";
import { type PathBlock, listPathStages } from "../plans/path/path-stages";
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

const BLOCKS_AHEAD = 2;

/** The one being studied and the one after it. */
const COMPANY_LESSONS = 2;

export type GoalPreparation = SessionPreparation & { mockAhead: boolean };

const isTodo = (item: PathItem) => item.status === "todo";

function listBlocksLeft(facts: PathFacts): PathBlock<PathItem>[] {
  const current = findCurrentBlock(facts);
  const first = current.kind === "finished" ? null : findBlockPlace(facts.items, current.next.key);
  const blocks = listPathStages(facts.items).flatMap((stage) => stage.blocks);
  const start = blocks.findIndex(({ lessons }) => lessons[0]?.key === first?.block.lessons[0]?.key);

  return start === -1
    ? []
    : blocks
        .slice(start)
        .filter(({ lessons }, index) => index === 0 || lessons.some((item) => isTodo(item)));
}

function listUnoutlinedSkills(lessons: readonly PathItem[]): string[] {
  return lessons.flatMap((item) =>
    isTodo(item) && !item.lessonId && item.skillId ? [item.skillId] : [],
  );
}

function isMockAhead({ block, facts }: { block: PathBlock<PathItem>; facts: PathFacts }): boolean {
  if (!facts.longTask || findCurrentBlock(facts).kind === "longTask") {
    return false;
  }

  const studied = countStudied(facts.items) + block.lessons.filter(isTodo).length;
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
    ...NOTHING_TO_PREPARE,
    lessonIds: guest ? planned : filterUnwritten({ lessonIds: planned, states }),
    mockAhead: false,
    plannedLessonIds: planned,
  };
}

/**
 * What a goal needs written so that finishing a block rarely meets a wait: the current block's
 * lessons now, the first lesson of each of the next two blocks in the background, the topics to
 * outline for those blocks, and a mock's paper when one comes next. A guest gets the one lesson
 * they're about to start. Workflow bridge: ids must come from preparation access.
 */
export async function listGoalPreparation({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<GoalPreparation> {
  const [goal, tier] = await Promise.all([
    prisma.goal.findUnique({ where: { id: goalId, userId } }),
    getLearnerTier({ goalId, userId }),
  ]);

  const facts = goal?.status === "active" ? await loadPathFacts({ goal, now: new Date() }) : null;

  if (!goal || !facts) {
    return { ...NOTHING_TO_PREPARE, mockAhead: false };
  }

  const guest = tier === "guest";

  if (goal.organizationId) {
    return prepareCompanyPlan({ facts, guest });
  }

  const [current, ...following] = listBlocksLeft(facts);
  const ahead = guest ? [] : following.slice(0, BLOCKS_AHEAD);
  const open = current?.lessons.filter(isTodo) ?? [];
  const soonLessons = (guest ? open.slice(0, 1) : open).flatMap((item) => item.lessonId ?? []);

  const laterLessons = ahead.flatMap(
    ({ lessons }) => lessons.find((item) => isTodo(item))?.lessonId ?? [],
  );

  const soon = [...new Set(soonLessons)];
  const later = laterLessons.filter((lessonId) => !soon.includes(lessonId));
  const plannedLessonIds = [...soon, ...later];
  const states = await getLessonGenerationStates(plannedLessonIds);

  return {
    forExam: goal.kind === "exam",
    laterLessonIds: filterUnwritten({ lessonIds: later, states }),
    // A guest's next lesson goes through its request, which can also retry a failed run.
    lessonIds: guest ? soon : filterUnwritten({ lessonIds: soon, states }),
    mockAhead: !guest && current !== undefined && isMockAhead({ block: current, facts }),
    personalized:
      !guest && plannedLessonIds.length > 0 && (await hasPersonalLayer({ goal, userId })),
    plannedLessonIds,
    standInSkillIds: [
      ...new Set(
        listUnoutlinedSkills([current, ...ahead].flatMap((block) => block?.lessons ?? [])),
      ),
    ],
  };
}
