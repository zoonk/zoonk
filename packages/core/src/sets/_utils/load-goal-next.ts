import "server-only";
import { type Goal, type GoalSet, type GoalSetStop, prisma } from "@zoonk/db";
import { getExamCalendar, getGoalDateKind } from "../../exams/_utils/exam-calendar";
import { getExamName } from "../../exams/exam-name";
import { FINAL_STRETCH_DAYS, getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { isNextOutlinePending } from "../../lookahead/_utils/next-outline";
import { readSkillCourses } from "../../lookahead/plan-outline-needs";
import { type GoalAgenda, type GoalNext, type GoalStop } from "../set-contract";
import { cutSet, isLearnItem, withoutCut } from "./cut-set";
import { type PlannedStop, planNextSet } from "./planned-set";
import { loadReviewStop, sizeReviewStop } from "./review-stop";
import { type ReadSetBlueprint, type SetClient, type SetFacts, loadSetFacts } from "./set-facts";
import { getGoalSetId } from "./set-id";
import { loadSetTitle } from "./set-title";
import { loadDatedMockStop, toStopViews } from "./stop-views";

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
  readReviewClaims?: () => Promise<string[]>;
  readReviewPlan?: () => Promise<GoalPlan>;
  readBlueprint?: ReadSetBlueprint;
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

function loadExamBlueprint({ examBlueprintId, language }: Goal) {
  return examBlueprintId ? loadLearnerBlueprint({ examBlueprintId, language }) : null;
}

async function loadExamLine({
  facts,
  goal,
  readBlueprint,
}: Pick<NextContext, "facts" | "goal" | "readBlueprint">) {
  const daysLeft =
    goal.kind === "exam"
      ? getDaysToExam({ targetDate: goal.targetDate, today: facts.today })
      : null;

  if (daysLeft === null || daysLeft < 0 || daysLeft > FINAL_STRETCH_DAYS) {
    return null;
  }

  const blueprint = await (readBlueprint ? readBlueprint() : loadExamBlueprint(goal));

  // A date the exam's calendar doesn't hold is the learner's own, so it reads as confirmed.
  const calendar = getExamCalendar({ blueprint, goal });

  return {
    daysLeft,
    estimated: calendar.days.length > 0 && getGoalDateKind({ blueprint, goal }).estimated,
    name: getExamName({ blueprint, goal }),
  };
}

/** A lesson started elsewhere stays available even when the next new lesson is held. */
function nextStopIndex(stops: readonly GoalStop[]): number {
  const open = stops.findIndex((stop) => stop.status === "todo" || stop.status === "active");

  if (!stops[open]?.hold) {
    return open;
  }

  const admitted = stops.findIndex(
    (stop) =>
      stop.status === "active" || (stop.kind === "lesson" && !stop.hold && stop.status === "todo"),
  );

  return admitted === -1 ? open : admitted;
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
    practice: facts.practice,
    prerequisites: facts.prerequisites,
    sets: facts.sets,
  });

  return plan.status === "set" ? { ...plan.set, id: null, title: null } : plan.status;
}

type DatedMock = Extract<GoalNext, { status: "set" }>["datedMock"];

type SetAgenda =
  | (Extract<GoalAgenda, { status: "set" }> & { shown: ShownSet })
  | { datedMock: DatedMock; status: "finished" }
  | { datedMock: DatedMock; status: "preparing" };

/** What's under way goes on first; otherwise the mock the learner dated comes before the rest. */
function pickNextKey({
  datedMock,
  review,
  stops,
  nextIndex,
}: {
  datedMock: DatedMock;
  nextIndex: number;
  review: GoalStop | null;
  stops: readonly GoalStop[];
}): string | null {
  const active = [...stops, ...(review ? [review] : [])].find((stop) => stop.status === "active");

  if (active) {
    return active.key;
  }

  if (datedMock) {
    return datedMock.key;
  }

  return review?.status === "todo" ? review.key : (stops[nextIndex]?.key ?? null);
}

export async function loadSetAgenda({
  client,
  facts,
  goal,
  now,
  readReviewClaims,
  readReviewPlan,
  readBlueprint,
  sized,
}: NextContext & { sized?: boolean }): Promise<SetAgenda> {
  const set = toShownSet({ facts });
  const dated = loadDatedMockStop({ client, facts, goal, now, readBlueprint });

  if (typeof set === "string") {
    return { datedMock: await dated, status: set };
  }

  const [stops, datedMock] = await Promise.all([
    toStopViews({ client, facts, goal, now, readBlueprint, set }),
    dated,
  ]);

  const nextIndex = nextStopIndex(stops);

  const review = await loadReviewStop({
    client,
    facts,
    goal,
    longTask: set.kind !== "lessons",
    nextIndex,
    readBlueprint,
    readReviewClaims,
    readReviewPlan,
    sized,
    stops,
  });

  return {
    datedMock,
    nextKey: pickNextKey({ datedMock, nextIndex, review, stops }),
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
  { client, facts, goal, readBlueprint }: NextContext,
  pendingAgenda: SetAgenda | Promise<SetAgenda>,
): Promise<GoalNext> {
  const [agenda, exam] = await Promise.all([
    pendingAgenda,
    loadExamLine({ facts, goal, readBlueprint }),
  ]);

  if (agenda.status === "preparing") {
    const next = facts.items.find((item) => isLearnItem(item) && item.status === "todo");
    const courses = readSkillCourses({ graph: facts.graph, primaryCourseId: goal.primaryCourseId });

    const writing = await isNextOutlinePending({
      courses,
      goal,
      lessonsAskedAt: facts.lessonsAskedAt,
      skillId: next?.skillId ?? null,
    });

    return { datedMock: agenda.datedMock, exam, status: "preparing", writing };
  }

  if (agenda.status === "finished") {
    return {
      datedMock: agenda.datedMock,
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

  const { datedMock, nextKey, review, set, shown } = agenda;

  const [following, title] = await Promise.all([
    loadFollowing({ client, facts, set: shown }),
    shown.id ? shown.title : loadSetTitle({ client, facts, set: shown }),
  ]);

  return {
    datedMock,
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
  readBlueprint,
  timeZone,
}: {
  client?: SetClient;
  readBlueprint?: ReadSetBlueprint;
  goal: Goal;
  now: Date;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<GoalNext | null> {
  const facts = await loadSetFacts({
    client,
    currentOnly: true,
    goal,
    now,
    readBlueprint,
    timeZone,
  });

  return facts && buildGoalNext({ client, facts, goal, now, readBlueprint });
}
