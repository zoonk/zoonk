import "server-only";
import { toIsoDate } from "../../plans/path/plan-date";
import { isReviewOff } from "../../plans/path/study-choices";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalNext, type GoalStop, getReviewKey } from "../set-contract";
import { buildDailyReview, findDailyReview } from "./daily-review";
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
      select: { finishedOn: true },
      take: RECENT_LESSONS,
      where: { kind: "learn", session: { goalId: goal.id }, status: "completed" },
    }),
  ]);

  const lessonDone = lessons.some((block) => block.finishedOn?.getTime() === facts.today.getTime());

  return { lessonDone, record, studied: lessons.length > 0 };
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
    minutes: null,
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
  "facts" | "goal" | "readReviewClaims" | "readReviewPlan" | "readBlueprint"
>;

function toReviewDay({
  facts,
  goal,
  readReviewClaims,
  readReviewPlan,
  readBlueprint,
}: ReviewInput) {
  return { facts, goal, readBlueprint, readClaims: readReviewClaims, readPlan: readReviewPlan };
}

function reviewPosition({
  lessonDone,
  nextIndex,
  stops,
}: {
  lessonDone: boolean;
  nextIndex: number;
  stops: readonly GoalStop[];
}) {
  const nextLesson = stops[nextIndex]?.kind === "lesson" ? stops[nextIndex] : null;
  const before = nextIndex === -1 ? stops.at(-1) : stops[nextIndex - 1];
  const afterKey = (lessonDone ? before : nextLesson)?.key ?? null;

  return { afterKey, waitsForLesson: !lessonDone && nextLesson !== null };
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
  nextIndex,
  readReviewClaims,
  readReviewPlan,
  readBlueprint,
  sized = true,
  stops,
}: Omit<NextContext, "now"> & {
  /** The open stop is a mock, an essay or a test, which the Review has no place beside. */
  longTask: boolean;
  nextIndex: number;
  /**
   * False when only whether there's a Review matters while it waits for the day's lesson: its
   * questions are then left unchosen when a mistake already makes one (`sizeReviewStop`).
   */
  sized?: boolean;
  stops: readonly GoalStop[];
}): Promise<ReviewStop | null> {
  const { lessonDone, record, studied } = await loadReviewDay({ client, facts, goal });
  const key = getReviewKey(toIsoDate(facts.today));
  const { afterKey, waitsForLesson } = reviewPosition({ lessonDone, nextIndex, stops });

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
  // goal nobody has studied yet has nothing of its own to go back to. A learner who turned it off
  // gets none until they bring it back, while one they already started stays theirs to finish.
  if (longTask || !studied || isReviewOff({ settings: facts.settings, today: facts.today })) {
    return null;
  }

  const status = waitsForLesson ? "later" : "todo";
  const day = toReviewDay({ facts, goal, readBlueprint, readReviewClaims, readReviewPlan });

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

  return review && { ...stop, questions: review.questions };
}
