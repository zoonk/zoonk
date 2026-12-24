import { and, param, preparedRead, prisma } from "@zoonk/db";
import "server-only";
import { toIsoDate } from "../../plans/path/plan-date";
import { isReviewOff } from "../../plans/path/study-choices";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalNext, type GoalStop, getReviewKey } from "../goal-next-contract";
import { buildDailyReview } from "./daily-review";
import { type NextContext } from "./goal-agenda";
import { toReviewFields } from "./stop-view";

/** Enough of the goal's latest finished lessons to tell whether one was finished today. */
const RECENT_LESSONS = 5;

const readFinishedLessonDays = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.kind.eq("learn"),
      row.session.some((session) => session.goalId.eq(values.goalId)),
      row.status.eq("completed"),
    ),
  )
    .orderBy((row) => row.completedAt.desc())
    .limit(RECENT_LESSONS)
    .select("finishedOn")
    .prepared.all(),
);

const readReviewRecord = preparedRead(
  { goalId: param.uuid, localDate: param.day, userId: param.uuid },
  (values) =>
    prisma.orm.public.StudySession.where({
      goalId: values.goalId,
      localDate: values.localDate,
      userId: values.userId,
    })
      .select("id", "reviewClaimedAt")
      .prepared.first(),
);

/**
 * The day's record of the goal, whether a lesson of the goal was finished on that day, and whether
 * the goal has a finished lesson at all.
 */
async function loadReviewDay({ client, facts, goal }: Omit<NextContext, "now">) {
  const [record, lessons] = await Promise.all([
    readReviewRecord({ goalId: goal.id, localDate: facts.today, userId: goal.userId }, client),
    readFinishedLessonDays({ goalId: goal.id }, client),
  ]);

  const lessonDone = lessons.some((block) => block.finishedOn?.getTime() === facts.today.getTime());

  return { lessonDone, record, studied: lessons.length > 0 };
}

type ReviewStop = NonNullable<Extract<GoalNext, { status: "study" }>["review"]>;

function toReviewStop({
  afterKey,
  ...fields
}: Parameters<typeof toReviewFields>[0] & { afterKey: string | null }): ReviewStop {
  return { ...toReviewFields(fields), afterKey };
}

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
  const next = stops[nextIndex];
  const before = nextIndex === -1 ? stops.at(-1) : stops[nextIndex - 1];
  // A lesson held by a limit can't start today, so nothing waits for it.
  const waitsForLesson = !lessonDone && next?.kind === "lesson" && !next.hold;
  const afterKey = (waitsForLesson ? next : before)?.key ?? null;

  return { afterKey, waitsForLesson };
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
  stops,
}: Omit<NextContext, "now"> & {
  /** The open stop is a mock, an essay or a test, which the Review has no place beside. */
  longTask: boolean;
  nextIndex: number;
  stops: readonly GoalStop[];
}): Promise<ReviewStop | null> {
  const { lessonDone, record, studied } = await loadReviewDay({ client, facts, goal });
  const key = getReviewKey(toIsoDate(facts.today));
  const { afterKey, waitsForLesson } = reviewPosition({ lessonDone, nextIndex, stops });

  if (record?.reviewClaimedAt) {
    const blocks = await client.orm.public.StudySessionBlock.where({
      kind: "review",
      sessionId: record.id,
    })
      .select("estimatedMinutes", "id", "payload", "sessionId", "startedAt", "status")
      .all();

    const block = blocks.find((row) => readBlockPayload(row).daily);

    if (!block || block.status === "skipped") {
      return null;
    }

    const payload = readBlockPayload(block);
    const questions = payload.play ? null : getBlockItemIds(payload).length;
    const status = block.status === "completed" ? "done" : "active";

    // Only a Review that's under way stays beside a long task, so the learner can go on with it.
    return longTask && status === "done"
      ? null
      : toReviewStop({ afterKey, block, key, questions, status });
  }

  // The Review follows the day's first finished lesson: a long task has no lesson to follow, and a
  // goal nobody has studied yet has nothing of its own to go back to. A learner who turned it off
  // gets none until they bring it back, while one they already started stays theirs to finish.
  if (longTask || !studied || isReviewOff({ settings: facts.settings, today: facts.today })) {
    return null;
  }

  const status = waitsForLesson ? "later" : "todo";

  const review = await buildDailyReview(
    toReviewDay({ facts, goal, readBlueprint, readReviewClaims, readReviewPlan }),
  );

  return (
    review && toReviewStop({ afterKey, block: null, key, questions: review.questions, status })
  );
}
