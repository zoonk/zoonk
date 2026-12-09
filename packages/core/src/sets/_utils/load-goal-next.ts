import "server-only";
import { type Goal, type GoalSet, type GoalSetStop, prisma } from "@zoonk/db";
import { getExamCalendar, getGoalDateKind } from "../../exams/_utils/exam-calendar";
import { getExamName } from "../../exams/exam-name";
import { FINAL_STRETCH_DAYS, getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { type GoalNext, type GoalStop } from "../set-contract";
import { cutSet, withoutCut } from "./cut-set";
import { type PlannedStop, planNextSet } from "./planned-set";
import { loadReviewStop } from "./review-stop";
import { type SetClient, type SetFacts, loadSetFacts } from "./set-facts";
import { loadSetTitle } from "./set-title";
import { toStopViews } from "./stop-views";

export type ShownSet = Pick<GoalSet, "chapterId" | "kind" | "phase" | "skillId"> & {
  id: string | null;
  stops: (PlannedStop & { blockId?: string | null; status?: GoalSetStop["status"] })[];
  title: string | null;
};

export type NextContext = {
  client: SetClient;
  facts: SetFacts;
  goal: Goal;
  now: Date;
  readReviewPlan?: () => Promise<GoalPlan>;
};

/**
 * What the next set of lessons teaches and how many it holds, worked out as if this set's lessons
 * were studied and every lesson after them were outlined: what the learner will get, before it
 * can open.
 */
async function loadFollowing({
  client,
  facts,
  set,
}: Pick<NextContext, "client" | "facts"> & { set: ShownSet }) {
  const taken = new Set(set.stops.flatMap((stop) => (stop.kind === "lesson" ? [stop.key] : [])));

  const after = withoutCut({
    cut: { lessons: facts.items.filter((item) => taken.has(item.key)) },
    items: facts.items,
  });

  const result = cutSet({ asIfOutlined: true, items: after, prerequisites: facts.prerequisites });

  if (result.status !== "cut") {
    return null;
  }

  const { chapterId, lessons, phase, skillId } = result.cut;

  const title = await loadSetTitle({
    client,
    facts,
    set: {
      chapterId,
      kind: "lessons",
      phase,
      skillId: chapterId ? null : skillId,
      stops: lessons.map((lesson) => ({
        key: lesson.key,
        kind: "lesson",
        lessonId: lesson.lessonId,
        planItemId: lesson.id,
        title: lesson.title,
      })),
    },
  });

  return title ? { lessons: lessons.length, title } : null;
}

async function loadExamLine({ facts, goal }: Pick<NextContext, "facts" | "goal">) {
  const daysLeft =
    goal.kind === "exam"
      ? getDaysToExam({ targetDate: goal.targetDate, today: facts.today })
      : null;

  if (daysLeft === null || daysLeft < 0 || daysLeft > FINAL_STRETCH_DAYS) {
    return null;
  }

  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
    : null;

  // A date the exam's calendar doesn't hold is the learner's own, so it reads as confirmed.
  const calendar = getExamCalendar({ blueprint, goal });

  return {
    daysLeft,
    estimated: calendar.days.length > 0 && getGoalDateKind({ blueprint, goal }).estimated,
    name: getExamName({ blueprint, goal }),
  };
}

/**
 * A Review that's under way or free to start comes before the set's next stop: it's free once the
 * day's first lesson is finished, wherever that lesson was, a set finished earlier today included.
 */
function getNextKey({
  review,
  stops,
}: {
  review: { key: string; status: GoalStop["status"] } | null;
  stops: readonly GoalStop[];
}): string | null {
  const open = stops.find((stop) => stop.status === "todo" || stop.status === "active");
  const reviewNext = review?.status === "active" || review?.status === "todo";

  return reviewNext ? review.key : (open?.key ?? null);
}

async function toShownSet({
  client,
  facts,
}: Pick<NextContext, "client" | "facts">): Promise<ShownSet | "finished" | "preparing"> {
  const { openSet } = facts;

  if (openSet) {
    return {
      ...openSet,
      stops: openSet.stops.map(({ titleSnapshot: title, ...stop }) => ({ ...stop, title })),
    };
  }

  const plan = planNextSet({
    items: facts.items,
    longTask: facts.longTask,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    prerequisites: facts.prerequisites,
    sets: facts.sets,
  });

  return plan.status === "set"
    ? { ...plan.set, id: null, title: await loadSetTitle({ client, facts, set: plan.set }) }
    : plan.status;
}

/** What comes next in a goal, from facts already loaded. It writes nothing. */
export async function buildGoalNext({
  client,
  facts,
  goal,
  now,
  readReviewPlan,
}: NextContext): Promise<GoalNext> {
  const [set, exam] = await Promise.all([
    toShownSet({ client, facts }),
    loadExamLine({ facts, goal }),
  ]);

  if (set === "preparing") {
    return { exam, status: "preparing", writing: facts.lessonsAskedAt !== null };
  }

  if (set === "finished") {
    return {
      exam,
      offer: await getNextLevelOffer({
        goal,
        items: facts.items,
        phaseChallengesRequired: facts.phaseChallengesRequired,
      }),
      status: "finished",
    };
  }

  const stops = await toStopViews({ client, facts, goal, now, set });

  const [review, following] = await Promise.all([
    loadReviewStop({
      client,
      facts,
      goal,
      longTask: set.kind !== "lessons",
      readReviewPlan,
      stops,
    }),
    loadFollowing({ client, facts, set }),
  ]);

  return {
    exam,
    following,
    nextKey: getNextKey({ review, stops }),
    review,
    set: { id: set.id, kind: set.kind, stops, title: set.title },
    status: "set",
  };
}

/**
 * Internal, for a worker with no session and for a write's answer: `goal` is one its caller
 * authorized, at the instant it authorized it. Null when the goal has nothing to go on to, such as
 * while its plan is built. It writes nothing.
 */
export async function loadGoalNext({
  client = prisma,
  goal,
  now,
  timeZone,
}: {
  client?: SetClient;
  goal: Goal;
  now: Date;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<GoalNext | null> {
  const facts = await loadSetFacts({ client, goal, now, timeZone });
  return facts && buildGoalNext({ client, facts, goal, now });
}
