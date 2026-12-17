import "server-only";
import { prisma } from "@zoonk/db";
import { getLessonGenerationStates } from "../library/generation/lesson-generation-state";
import { type PathItem } from "../plans/path/path-items";
import { cutSet, isLearnItem, withoutCut } from "../sets/_utils/cut-set";
import { planNextSet } from "../sets/_utils/planned-set";
import { type SetFacts, loadSetFacts } from "../sets/_utils/set-facts";
import { loadWindowChallenges } from "./_utils/window-challenges";
import { getLearnerTier } from "./learner-lookahead";
import {
  NOTHING_TO_PREPARE,
  type SessionPreparation,
  filterUnwritten,
  hasPersonalLayer,
} from "./session-preparation";

/** How many sets past the open one are kept outlined, with their first lesson written. */
const SETS_AHEAD = 2;

export type GoalPreparation = SessionPreparation & {
  /** A mock exam comes right after the open set, so its paper is written before it's reached. */
  mockAhead: boolean;
};

type Ahead = {
  /** The first lesson of each set that follows the open one. */
  firstLessonIds: string[];
  /** The path as it stands once the open set and the sets ahead are studied. */
  items: readonly PathItem[];
  /** Topics whose next lessons aren't outlined, so a set can't be cut from them yet. */
  unoutlinedSkillIds: string[];
};

/** The open set's lessons left to do, or the lessons of the set the goal opens next. */
function listOpenLessons(facts: SetFacts): PathItem[] {
  const keys = facts.openSet
    ? facts.openSet.stops.flatMap((stop) =>
        stop.kind === "lesson" && stop.status === "todo" ? [stop.key] : [],
      )
    : null;

  if (keys) {
    return facts.items.filter((item) => keys.includes(item.key));
  }

  const cut = cutSet({ items: facts.items, prerequisites: facts.prerequisites });
  return cut.status === "cut" ? cut.cut.lessons : [];
}

function findUnoutlinedSkill(items: readonly PathItem[]): string[] {
  const next = items.find((item) => isLearnItem(item) && item.status === "todo");
  return next && !next.lessonId && next.skillId ? [next.skillId] : [];
}

/** Cuts the sets that follow, each from the path as the one before leaves it. */
function lookAhead({
  facts,
  items,
  sets = SETS_AHEAD,
}: {
  facts: SetFacts;
  items: readonly PathItem[];
  sets?: number;
}): Ahead {
  const result = sets > 0 ? cutSet({ items, prerequisites: facts.prerequisites }) : null;

  if (result?.status !== "cut") {
    return {
      firstLessonIds: [],
      items,
      unoutlinedSkillIds: result ? findUnoutlinedSkill(items) : [],
    };
  }

  const [first] = result.cut.lessons;

  const rest = lookAhead({ facts, items: withoutCut({ cut: result.cut, items }), sets: sets - 1 });

  return {
    ...rest,
    firstLessonIds: [...(first?.lessonId ? [first.lessonId] : []), ...rest.firstLessonIds],
  };
}

/** Whether the set after the open one is a mock, read as if the open set were just finished. */
function isMockAhead({ facts, items }: { facts: SetFacts; items: readonly PathItem[] }): boolean {
  const finishedAt = new Date();
  const open = facts.openSet;

  const sets =
    open?.kind === "lessons"
      ? facts.sets.map((set) => (set.id === open.id ? { ...set, finishedAt, studied: true } : set))
      : facts.sets;

  const next = planNextSet({
    items,
    longTask: facts.longTask,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    practice: facts.practice,
    prerequisites: facts.prerequisites,
    sets,
  });

  return open?.kind === "lessons" && next.status === "set" && next.set.kind === "mock";
}

/**
 * What a goal needs written so that finishing a set rarely meets a wait: the open set's lessons
 * now, the first lesson of each of the next two sets in the background, the topics to outline for
 * those sets to be cut at all, and a mock's paper when one comes next. A guest gets the one lesson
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
    getLearnerTier(userId),
  ]);

  const facts = goal?.status === "active" ? await loadSetFacts({ goal, now: new Date() }) : null;

  if (!goal || !facts) {
    return { ...NOTHING_TO_PREPARE, mockAhead: false };
  }

  const guest = tier === "guest";
  const open = listOpenLessons(facts);
  const openLessonIds = open.flatMap((item) => item.lessonId ?? []);
  const afterOpen = withoutCut({ cut: { lessons: open }, items: facts.items });
  const ahead = guest ? null : lookAhead({ facts, items: afterOpen });
  const soonLessons = guest ? openLessonIds.slice(0, 1) : openLessonIds;
  const laterLessons = ahead?.firstLessonIds ?? [];

  const challenges = guest
    ? []
    : await loadWindowChallenges({ goalId, lessonIds: [...soonLessons, ...laterLessons], userId });

  const soon = [...new Set([...soonLessons, ...challenges])];
  const later = laterLessons.filter((lessonId) => !soon.includes(lessonId));
  const plannedLessonIds = [...soon, ...later];
  const states = await getLessonGenerationStates(plannedLessonIds);

  return {
    forExam: goal.kind === "exam",
    laterLessonIds: filterUnwritten({ lessonIds: later, states }),
    // A guest's next lesson goes through its request, which can also retry a failed run.
    lessonIds: guest ? soon : filterUnwritten({ lessonIds: soon, states }),
    mockAhead: !guest && isMockAhead({ facts, items: afterOpen }),
    personalized:
      !guest && plannedLessonIds.length > 0 && (await hasPersonalLayer({ goal, userId })),
    plannedLessonIds,
    standInSkillIds: [
      ...new Set([
        ...(open.length === 0 ? findUnoutlinedSkill(facts.items) : []),
        ...(ahead?.unoutlinedSkillIds ?? []),
      ]),
    ],
  };
}
