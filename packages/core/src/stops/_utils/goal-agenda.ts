import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getExamCalendar, getGoalDateKind } from "../../exams/_utils/exam-calendar";
import { getExamName } from "../../exams/exam-name";
import { FINAL_STRETCH_DAYS, getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getNextLevelOffer } from "../../goals/next-level-offer";
import { type GoalPlan } from "../../learner/_utils/goal-skill-graph";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { isNextOutlinePending } from "../../lookahead/_utils/next-outline";
import { readSkillCourses } from "../../lookahead/plan-outline-needs";
import { countLessonProgress } from "../../plans/_utils/work-progress";
import { type PathItem } from "../../plans/path/path-item";
import { type PathBlock, listPathStages, toPathStage } from "../../plans/path/path-stages";
import { type GoalAgenda, type GoalNext, type GoalStop } from "../goal-next-contract";
import { findShownLesson, loadBlockTitle } from "./block-title";
import { type CurrentBlock, findCurrentBlock, findFollowingBlock } from "./current-block";
import { type PathFacts, type ReadBlueprint, type StopClient, loadPathFacts } from "./path-facts";
import { loadReturningLesson } from "./returning-lesson";
import { loadReviewStop } from "./review-stop";
import { loadMistakesStop } from "./stage-mistakes";
import {
  toCloserStopView,
  toDatedMockStopView,
  toLongTaskStopView,
  toPathStops,
  toReturningStop,
} from "./stop-views";

export type NextContext = {
  client: StopClient;
  facts: PathFacts;
  goal: Goal;
  now: Date;
  readReviewClaims?: () => Promise<string[]>;
  readReviewPlan?: () => Promise<GoalPlan>;
  readBlueprint?: ReadBlueprint;
};

function getBlockSubject({
  block,
  facts,
  goal,
}: Pick<NextContext, "facts" | "goal"> & { block: PathBlock<PathItem> }): string | null {
  const first = findShownLesson(block);

  const area =
    first?.facts?.subject?.area ??
    facts.graph.skills.find((skill) => skill.skillId === first?.skillId)?.area;

  return goal.kind === "exam" ? area || null : null;
}

async function loadFollowing({
  block,
  client,
  facts,
}: Pick<NextContext, "client" | "facts"> & { block: PathBlock<PathItem> | null }) {
  const title = block && (await loadBlockTitle({ block, client, facts }));
  const lessons = block ? countLessonProgress(block.lessons).total : 0;

  return title && lessons > 0 ? { lessons, title } : null;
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

type StudyBlock = Extract<CurrentBlock, { kind: "lessons" | "longTask" }>;

type DatedMock = GoalStop | null;

type PathAgenda =
  | (Extract<GoalAgenda, { status: "study" }> & { current: StudyBlock })
  | { datedMock: DatedMock; status: "finished" }
  | {
      current: Extract<CurrentBlock, { kind: "preparing" }>;
      datedMock: DatedMock;
      mistakes: GoalStop | null;
      status: "preparing";
    };

/**
 * What's under way goes on first; otherwise the mock the learner dated, then the stage's mistakes,
 * then the day's Review once it's due, before the rest.
 */
function pickNextKey({
  datedMock,
  mistakes,
  nextIndex,
  review,
  stops,
}: {
  datedMock: DatedMock;
  mistakes: GoalStop | null;
  nextIndex: number;
  review: GoalStop | null;
  stops: readonly GoalStop[];
}): string | null {
  const shown = [datedMock, mistakes, ...stops, review].filter((stop) => stop !== null);
  const active = shown.find((stop) => stop.status === "active");
  const due = [datedMock, mistakes, review?.status === "todo" ? review : null];

  return (active ?? due.find((stop) => stop !== null))?.key ?? stops[nextIndex]?.key ?? null;
}

export async function loadPathAgenda({
  client,
  facts,
  goal,
  now,
  readReviewClaims,
  readReviewPlan,
  readBlueprint,
}: NextContext): Promise<PathAgenda> {
  const current = findCurrentBlock(facts);
  const context = { client, facts, goal, now };
  const dated = toDatedMockStopView({ ...context, readBlueprint });

  if (current.kind === "finished") {
    return { datedMock: await dated, status: "finished" };
  }

  const mistakes = loadMistakesStop({ ...context, current, readPlan: readReviewPlan });

  if (current.kind === "preparing") {
    const [datedMock, shown] = await Promise.all([dated, mistakes]);
    return { current, datedMock, mistakes: shown, status: "preparing" };
  }

  const [stops, datedMock, shown] = await Promise.all([
    current.kind === "longTask"
      ? toLongTaskStopView({ ...context, longTask: current.longTask, readBlueprint }).then(
          (stop) => [stop],
        )
      : toPathStops({ ...context, ...current }),
    dated,
    mistakes,
  ]);

  const nextIndex = stops.findIndex((stop) => stop.status === "todo" || stop.status === "active");

  const review = await loadReviewStop({
    client,
    facts,
    goal,
    longTask: current.kind === "longTask",
    nextIndex,
    readBlueprint,
    readReviewClaims,
    readReviewPlan,
    stops,
  });

  return {
    block: { stops },
    current,
    datedMock,
    mistakes: shown,
    nextKey: pickNextKey({ datedMock, mistakes: shown, nextIndex, review, stops }),
    review,
    status: "study",
  };
}

async function loadFightsLeft(context: NextContext): Promise<GoalStop[]> {
  const stops = await Promise.all(
    listPathStages(context.facts.items).flatMap(({ end, ...stage }) =>
      end?.kind === "boss" && end.status === "skipped"
        ? [toCloserStopView({ ...context, item: end, stage: { ...stage, end } })]
        : [],
    ),
  );

  return stops.filter((stop) => stop !== null);
}

async function loadReturningStop({
  client,
  facts,
  goal,
  now,
}: NextContext): Promise<GoalStop | null> {
  const stop = await loadReturningLesson({ client, facts, goal, now, userId: goal.userId });
  return stop && toReturningStop({ client, facts, goal, now, stop });
}

export async function completeGoalNext(
  context: NextContext,
  pendingAgenda: PathAgenda | Promise<PathAgenda>,
): Promise<GoalNext> {
  const { client, facts, goal, readBlueprint } = context;

  const [agenda, exam] = await Promise.all([
    pendingAgenda,
    loadExamLine({ facts, goal, readBlueprint }),
  ]);

  if (agenda.status === "finished") {
    const [fights, offer, returning] = await Promise.all([
      loadFightsLeft(context),
      getNextLevelOffer({ goal, graph: facts.graph, items: facts.items }),
      loadReturningStop(context),
    ]);

    return { datedMock: agenda.datedMock, exam, fights, offer, returning, status: "finished" };
  }

  const { current } = agenda;
  const stage = toPathStage({ calls: facts.calls, stage: current.stage });

  if (agenda.status === "preparing") {
    const writing = await isNextOutlinePending({
      courses: readSkillCourses({ graph: facts.graph, primaryCourseId: goal.primaryCourseId }),
      goal,
      lessonsAskedAt: facts.lessonsAskedAt,
      skillId: agenda.current.next.skillId,
    });

    return {
      datedMock: agenda.datedMock,
      exam,
      mistakes: agenda.mistakes,
      stage,
      status: "preparing",
      writing,
    };
  }

  const { block } = agenda.current;
  const longTask = agenda.current.kind === "longTask";

  const [following, returning, title] = await Promise.all([
    loadFollowing({
      block: longTask ? block : findFollowingBlock({ block, items: facts.items }),
      client,
      facts,
    }),
    longTask ? null : loadReturningStop(context),
    longTask ? null : loadBlockTitle({ block, client, facts }),
  ]);

  return {
    block: {
      kind: agenda.current.kind,
      stops: agenda.block.stops,
      subject: longTask ? null : getBlockSubject({ block, facts, goal }),
      title,
    },
    datedMock: agenda.datedMock,
    exam,
    following,
    mistakes: agenda.mistakes,
    nextKey: agenda.nextKey,
    returning,
    review: agenda.review,
    stage,
    status: "study",
  };
}

/** What comes next in a goal, from facts already loaded. It writes nothing. */
export async function buildGoalNext(context: NextContext): Promise<GoalNext> {
  return completeGoalNext(context, loadPathAgenda(context));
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
  client?: StopClient;
  readBlueprint?: ReadBlueprint;
  goal: Goal;
  now: Date;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<GoalNext | null> {
  const facts = await loadPathFacts({ client, goal, now, readBlueprint, timeZone });
  return facts && buildGoalNext({ client, facts, goal, now, readBlueprint });
}
