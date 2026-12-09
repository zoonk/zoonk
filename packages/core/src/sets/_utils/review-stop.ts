import "server-only";
import { getBlockFinishDay } from "../../learner/_utils/activity-day";
import { toIsoDate } from "../../plans/path/plan-date";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalNext, type GoalStop, getReviewKey } from "../set-contract";
import { buildDailyReview, findDailyReview, getReviewMinutes } from "./daily-review";
import { type NextContext } from "./load-goal-next";
import { type StopBlock } from "./stop-view";

/** Enough of the goal's latest finished lessons to tell whether one was finished today. */
const RECENT_LESSONS = 5;

/**
 * The day's record of the goal, whether a lesson of the goal was finished on that day, and whether
 * the goal has a finished lesson at all.
 */
async function loadReviewDay({ client, facts, goal }: Omit<NextContext, "now">) {
  const [record, lessons] = await Promise.all([
    client.studySession.findUnique({
      select: { id: true, reviewClaimedAt: true },
      where: { userGoalDate: { goalId: goal.id, localDate: facts.today, userId: goal.userId } },
    }),
    client.studySessionBlock.findMany({
      orderBy: { completedAt: "desc" },
      select: { completedAt: true, finishedOn: true, status: true },
      take: RECENT_LESSONS,
      where: { kind: "learn", session: { goalId: goal.id }, status: "completed" },
    }),
  ]);

  const lessonDone = lessons.some(
    (block) => getBlockFinishDay({ block, goal })?.getTime() === facts.today.getTime(),
  );

  return { lessonDone, record, studied: lessons.length > 0 };
}

function getAfterKey({
  lessonDone,
  stops,
}: {
  lessonDone: boolean;
  stops: readonly GoalStop[];
}): string | null {
  const nextLesson = stops.find(
    (stop) => stop.kind === "lesson" && (stop.status === "todo" || stop.status === "active"),
  );

  if (!lessonDone) {
    return nextLesson?.key ?? null;
  }

  const firstOpen = stops.findIndex((stop) => stop.status === "todo" || stop.status === "active");
  const before = firstOpen === -1 ? stops.at(-1) : stops[firstOpen - 1];

  return before?.key ?? null;
}

function toReviewStop({
  afterKey,
  block,
  key,
  review,
  status,
}: {
  afterKey: string | null;
  block: StopBlock | null;
  key: string;
  /** Null for a Review whose questions aren't chosen yet. */
  review: { questions: number | null };
  status: GoalStop["status"];
}): ReviewStop {
  const open = status === "todo" || status === "active" || status === "later";

  return {
    afterKey,
    answeredShare: status === "done" ? 1 : 0,
    big: false,
    blockId: block?.id ?? null,
    canSkip: open,
    fullPaper: false,
    hold: null,
    key,
    kind: "review",
    lessonId: null,
    minutes: review.questions === null ? null : getReviewMinutes(review.questions),
    number: null,
    planItemId: null,
    questions: review.questions,
    sessionId: block?.sessionId ?? null,
    status,
    summary: null,
    title: null,
    wait: null,
  };
}

type ReviewStop = NonNullable<Extract<GoalNext, { status: "set" }>["review"]>;

type ReviewInput = Pick<
  NextContext,
  "facts" | "goal" | "readReviewClaims" | "readReviewPlan" | "readReviewStructure"
>;

function toReviewDay({
  facts,
  goal,
  readReviewClaims,
  readReviewPlan,
  readReviewStructure,
}: ReviewInput) {
  return {
    goal,
    items: facts.items,
    readClaims: readReviewClaims,
    readPlan: readReviewPlan,
    readStructure: readReviewStructure,
    timeZone: facts.timeZone,
    today: facts.today,
  };
}

/**
 * The goal's one Review of its local day. Before it's claimed it's worked out from what's due; once
 * started it reads from its block for the rest of the day, and a skipped one is gone.
 */
export async function loadReviewStop({
  client,
  facts,
  goal,
  longTask,
  readReviewClaims,
  readReviewPlan,
  readReviewStructure,
  sized = true,
  stops,
}: Omit<NextContext, "now"> & {
  /** The open stop is a mock, an essay or a test, which the Review has no place beside. */
  longTask: boolean;
  /**
   * False when only whether there's a Review matters while it waits for the day's lesson: its
   * questions are then left unchosen when a mistake already makes one (`sizeReviewStop`).
   */
  sized?: boolean;
  stops: readonly GoalStop[];
}): Promise<ReviewStop | null> {
  const { lessonDone, record, studied } = await loadReviewDay({ client, facts, goal });
  const key = getReviewKey(toIsoDate(facts.today));
  const afterKey = getAfterKey({ lessonDone, stops });

  if (record?.reviewClaimedAt) {
    const blocks = await client.studySessionBlock.findMany({
      select: {
        estimatedMinutes: true,
        id: true,
        payload: true,
        sessionId: true,
        startedAt: true,
        status: true,
      },
      where: { kind: "review", sessionId: record.id },
    });

    const block = blocks.find((row) => readBlockPayload(row).daily);

    if (!block || block.status === "skipped") {
      return null;
    }

    const questions = getBlockItemIds(readBlockPayload(block)).length;
    const status = block.status === "completed" ? "done" : "active";

    // Only a Review that's under way stays beside a long task, so the learner can go on with it.
    return longTask && status === "done"
      ? null
      : toReviewStop({ afterKey, block, key, review: { questions }, status });
  }

  // The Review follows the day's first finished lesson: a long task has no lesson to follow, and a
  // goal nobody has studied yet has nothing of its own to go back to.
  if (longTask || !studied) {
    return null;
  }

  const hasLessonAhead = stops.some(
    (stop) => stop.kind === "lesson" && (stop.status === "todo" || stop.status === "active"),
  );

  const status = lessonDone || !hasLessonAhead ? "todo" : "later";
  const day = toReviewDay({ facts, goal, readReviewClaims, readReviewPlan, readReviewStructure });

  if (!sized && status === "later") {
    const presence = await findDailyReview(day);

    return presence
      ? toReviewStop({
          afterKey,
          block: null,
          key,
          review: { questions: presence === true ? null : presence.questions },
          status,
        })
      : null;
  }

  const review = await buildDailyReview(day);
  return review && toReviewStop({ afterKey, block: null, key, review, status });
}

/** Chooses the questions of a Review `loadReviewStop` left unsized, for a screen that shows them. */
export async function sizeReviewStop(
  input: ReviewInput & { stop: ReviewStop | null },
): Promise<ReviewStop | null> {
  const { stop } = input;

  if (stop?.questions !== null) {
    return stop;
  }

  const review = await buildDailyReview(toReviewDay(input));

  return (
    review && { ...stop, minutes: getReviewMinutes(review.questions), questions: review.questions }
  );
}
