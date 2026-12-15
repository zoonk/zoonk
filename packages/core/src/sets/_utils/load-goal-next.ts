import "server-only";
import { type Goal, type GoalSet, type GoalSetStop, prisma } from "@zoonk/db";
import { getExamCalendar, getGoalDateKind } from "../../exams/_utils/exam-calendar";
import { getExamName } from "../../exams/exam-name";
import { FINAL_STRETCH_DAYS, getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { isNextOutlinePending } from "../../lookahead/_utils/next-outline";
import { readSkillCourses } from "../../lookahead/plan-outline-needs";
import { type GoalAgenda, type GoalNext, type GoalStop } from "../set-contract";
import { cutSet, isLearnItem, withoutCut } from "./cut-set";
import { type loadMockPaper } from "./long-task-size";
import { type PlannedStop, planNextSet } from "./planned-set";
import { loadReviewStop, sizeReviewStop } from "./review-stop";
import { type SetClient, type SetFacts, loadSetFacts } from "./set-facts";
import { getGoalSetId } from "./set-id";
import { loadSetTitle } from "./set-title";
import { toStopViews } from "./stop-views";

export type ShownSet = Pick<GoalSet, "chapterId" | "kind" | "number" | "phase" | "skillId"> & {
  id: string | null;
  stops: (PlannedStop & { blockId?: string | null; status?: GoalSetStop["status"] })[];
  title: string | null;
};

export type NextContext = {
  client: SetClient;
  facts: SetFacts;
  goal: Goal;
  now: Date;
  readMockPaper?: () => ReturnType<typeof loadMockPaper>;
  readReviewClaims?: () => Promise<string[]>;
  readReviewPlan?: () => Promise<GoalPlan>;
  readReviewStructure?: () => Promise<ExamStructure | null>;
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
  if (review?.status === "active" || review?.status === "todo") {
    return review.key;
  }

  const open = stops.filter((stop) => stop.status === "todo" || stop.status === "active");
  const [first] = open;

  // An admitted lesson stays open past the cap. A closing practice still needs the set's lessons.
  if (first?.hold) {
    return (
      open.find((stop) => stop.status === "active" || (stop.kind === "lesson" && !stop.hold))
        ?.key ?? first.key
    );
  }

  return first?.key ?? null;
}

function toShownSet({ facts }: Pick<NextContext, "facts">): ShownSet | "finished" | "preparing" {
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

  return plan.status === "set" ? { ...plan.set, id: null, title: null } : plan.status;
}

type SetAgenda =
  | (Extract<GoalAgenda, { status: "set" }> & { shown: ShownSet })
  | { status: "finished" }
  | { status: "preparing" };

export async function loadSetAgenda({
  client,
  facts,
  goal,
  now,
  readMockPaper,
  readReviewClaims,
  readReviewPlan,
  readReviewStructure,
  sized,
}: NextContext & { sized?: boolean }): Promise<SetAgenda> {
  const set = toShownSet({ facts });

  if (typeof set === "string") {
    return { status: set };
  }

  const stops = await toStopViews({ client, facts, goal, now, readMockPaper, set });

  const review = await loadReviewStop({
    client,
    facts,
    goal,
    longTask: set.kind !== "lessons",
    readReviewClaims,
    readReviewPlan,
    readReviewStructure,
    sized,
    stops,
  });

  return {
    nextKey: getNextKey({ review, stops }),
    review,
    set: {
      id: set.id ?? getGoalSetId({ goalId: goal.id, kind: set.kind, number: set.number }),
      stops,
    },
    shown: set,
    status: "set",
  };
}

/** Chooses the questions of a Review `loadSetAgenda` left unsized. */
export async function sizeSetAgenda(context: NextContext, agenda: SetAgenda): Promise<SetAgenda> {
  return agenda.status === "set"
    ? { ...agenda, review: await sizeReviewStop({ ...context, stop: agenda.review }) }
    : agenda;
}

/** Adds the context shown around the current stops on Today. */
export async function completeGoalNext(
  { client, facts, goal }: NextContext,
  pendingAgenda: SetAgenda | Promise<SetAgenda>,
): Promise<GoalNext> {
  const [agenda, exam] = await Promise.all([pendingAgenda, loadExamLine({ facts, goal })]);

  if (agenda.status === "preparing") {
    const next = facts.items.find((item) => isLearnItem(item) && item.status === "todo");
    const courses = readSkillCourses({ graph: facts.graph, primaryCourseId: goal.primaryCourseId });

    const writing = await isNextOutlinePending({
      courses,
      goal,
      lessonsAskedAt: facts.lessonsAskedAt,
      skillId: next?.skillId ?? null,
    });

    return { exam, status: "preparing", writing };
  }

  if (agenda.status === "finished") {
    return {
      exam,
      offer: await getNextLevelOffer({
        goal,
        graph: facts.graph,
        items: facts.items,
        phaseChallengesRequired: facts.phaseChallengesRequired,
      }),
      status: "finished",
    };
  }

  const { nextKey, review, set, shown } = agenda;

  const [following, title] = await Promise.all([
    loadFollowing({ client, facts, set: shown }),
    shown.id ? shown.title : loadSetTitle({ client, facts, set: shown }),
  ]);

  return {
    exam,
    following,
    nextKey,
    review,
    set: { ...set, kind: shown.kind, title },
    status: "set",
  };
}

/** What comes next in a goal, from facts already loaded. It writes nothing. */
export async function buildGoalNext(context: NextContext): Promise<GoalNext> {
  return completeGoalNext(context, loadSetAgenda(context));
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
