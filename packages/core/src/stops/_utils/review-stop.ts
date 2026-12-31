import "server-only";
import { toIsoDate } from "../../plans/path/plan-date";
import { isReviewOff } from "../../plans/path/study-choices";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { getReviewKey } from "../day-keys";
import { type GoalNext, type GoalStop } from "../goal-next-contract";
import { buildDailyReview } from "./daily-review";
import {
  buildEasyRound,
  findEasyRoundBlock,
  getEasyRoundKey,
  hadEasyRoundToday,
  isEasyRoundOver,
} from "./easy-round";
import { type NextContext } from "./goal-agenda";
import { toReviewFields } from "./stop-view";

/** Enough of the goal's latest finished lessons to tell whether one was finished today. */
const RECENT_LESSONS = 5;

/**
 * The day's record of the goal, whether a lesson of the goal was finished on that day, and whether
 * the goal has a finished lesson at all.
 */
async function loadReviewDay({ client, facts, goal }: Omit<NextContext, "now">) {
  const [record, lessons] = await Promise.all([
    client.query.studySessions.findFirst({
      columns: { id: true, reviewClaimedAt: true },
      where: { goalId: goal.id, localDate: { eq: facts.today }, userId: goal.userId },
    }),
    client.query.studySessionBlocks.findMany({
      columns: { finishedOn: true },
      limit: RECENT_LESSONS,
      orderBy: { completedAt: "desc" },
      where: { kind: "learn", session: { goalId: goal.id }, status: "completed" },
    }),
  ]);

  const lessonDone = lessons.some((block) => block.finishedOn?.getTime() === facts.today.getTime());

  return { lessonDone, record, studied: lessons.length > 0 };
}

type ReviewStop = NonNullable<Extract<GoalNext, { status: "study" }>["review"]>;

/** The day's Review before it takes its place: `due` is one nobody started. */
type DayReview = Pick<
  Parameters<typeof toReviewFields>[0],
  "block" | "easier" | "key" | "questions"
> & { lessonDone: boolean; status: "active" | "done" | "due" };

/** Puts the day's Review among the block's stops. One that's due waits for the day's first lesson. */
export function placeReview({
  nextIndex,
  review: { lessonDone, status, ...fields },
  stops,
}: {
  nextIndex: number;
  review: DayReview;
  stops: readonly GoalStop[];
}): ReviewStop {
  const next = stops[nextIndex];
  const before = nextIndex === -1 ? stops.at(-1) : stops[nextIndex - 1];
  // A lesson held by a limit can't start today, so nothing waits for it.
  const waitsForLesson = !lessonDone && next?.kind === "lesson" && !next.hold;
  const due = waitsForLesson ? "later" : "todo";

  return {
    ...toReviewFields({ ...fields, status: status === "due" ? due : status }),
    afterKey: (waitsForLesson ? next : before)?.key ?? null,
  };
}

/**
 * The round the learner asked for when lessons felt too hard, before any other stop until it's
 * over.
 */
async function loadEasyRound({
  client,
  facts,
  goal,
  now,
}: Pick<NextContext, "client" | "facts" | "goal" | "now">): Promise<DayReview | null> {
  const round = facts.settings.easyRound;

  if (!round) {
    return null;
  }

  const block = findEasyRoundBlock({ active: facts.active, round });
  const fields = { easier: true, key: getEasyRoundKey(round), lessonDone: true };

  if (block) {
    const questions = getBlockItemIds(block.payload).length;
    return { ...fields, block, questions, status: "active" };
  }

  if (await isEasyRoundOver({ client, goalId: goal.id, round })) {
    return null;
  }

  const content = await buildEasyRound({
    client,
    goal,
    items: facts.items,
    now,
    settings: facts.settings,
  });

  return content && { ...fields, block: null, questions: content.questions.length, status: "due" };
}

/**
 * The goal's one Review of its local day, or in its place the round they asked for, which that day
 * no Review follows. Before it's
 * claimed it's worked out from what's due; once started it reads from its block for the rest of the
 * day, and a skipped one is gone.
 */
export async function loadDayReview({
  client,
  facts,
  goal,
  longTask,
  now,
  readReview,
  readReviewClaims,
  readReviewPlan,
  readBlueprint,
}: NextContext & {
  /** The open stop is a mock, an essay or a test, which the Review has no place beside. */
  longTask: boolean;
}): Promise<DayReview | null> {
  const easyRound = longTask ? null : await loadEasyRound({ client, facts, goal, now });

  if (easyRound) {
    return easyRound;
  }

  const { lessonDone, record, studied } = await loadReviewDay({ client, facts, goal });
  const key = getReviewKey(toIsoDate(facts.today));

  if (record?.reviewClaimedAt) {
    const blocks = await client.query.studySessionBlocks.findMany({
      columns: {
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

    const payload = readBlockPayload(block);
    const questions = payload.play ? null : getBlockItemIds(payload).length;
    const status = block.status === "completed" ? "done" : "active";

    // Only a Review that's under way stays beside a long task, so the learner can go on with it.
    return longTask && status === "done" ? null : { block, key, lessonDone, questions, status };
  }

  // The Review follows the day's first finished lesson: a long task has no lesson to follow, and a
  // goal nobody has studied yet has nothing of its own to go back to. A learner who turned it off
  // gets none until they bring it back, while one they already started stays theirs to finish.
  if (
    longTask ||
    !studied ||
    isReviewOff({ settings: facts.settings, today: facts.today }) ||
    (await hadEasyRoundToday({ client, facts, goal }))
  ) {
    return null;
  }

  const review = await (readReview?.() ??
    buildDailyReview({
      facts,
      goal,
      readBlueprint,
      readClaims: readReviewClaims,
      readPlan: readReviewPlan,
    }));

  return review && { block: null, key, lessonDone, questions: review.questions, status: "due" };
}
