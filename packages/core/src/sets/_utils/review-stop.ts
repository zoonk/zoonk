import "server-only";
import { type StudySession } from "@zoonk/db";
import { getBlockFinishDay } from "../../learner/_utils/activity-day";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type GoalNext, type GoalStop, getReviewKey } from "../set-contract";
import { type DailyReview, buildDailyReview, getReviewMinutes } from "./daily-review";
import { type NextContext } from "./load-goal-next";
import { type StopBlock } from "./stop-view";

type ReviewDay = Pick<StudySession, "id" | "reviewClaimedAt"> | null;

/** The day's record of the goal, and whether a lesson of the goal was finished on that day. */
async function loadReviewDay({ client, facts, goal }: Omit<NextContext, "now">) {
  const record: ReviewDay = await client.studySession.findUnique({
    select: { id: true, reviewClaimedAt: true },
    where: { userGoalDate: { goalId: goal.id, localDate: facts.today, userId: goal.userId } },
  });

  const recent = await client.studySessionBlock.findMany({
    orderBy: { completedAt: "desc" },
    select: { completedAt: true, finishedOn: true, id: true, payload: true, status: true },
    take: 20,
    where: {
      OR: [{ kind: "learn", status: "completed" }, { sessionId: record?.id ?? goal.id }],
      session: { goalId: goal.id },
    },
  });

  const lessonDone = recent.some(
    (block) =>
      !readBlockPayload(block).daily &&
      getBlockFinishDay({ block, goal })?.getTime() === facts.today.getTime(),
  );

  return { lessonDone, record };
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
  review: Pick<DailyReview, "questions">;
  status: GoalStop["status"];
}): NonNullable<Extract<GoalNext, { status: "set" }>["review"]> {
  const open = status === "todo" || status === "active" || status === "later";

  return {
    afterKey,
    answeredShare: status === "done" ? 1 : 0,
    big: false,
    blockId: block?.id ?? null,
    canSkip: open,
    fullPaper: false,
    key,
    kind: "review",
    lessonId: null,
    minutes: getReviewMinutes(review.questions),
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

/**
 * The goal's one Review of its local day. Before it's claimed it's worked out from what's due; once
 * started it reads from its block for the rest of the day, and a skipped one is gone.
 */
export async function loadReviewStop({
  client,
  facts,
  goal,
  stops,
}: Omit<NextContext, "now"> & { stops: readonly GoalStop[] }) {
  const { lessonDone, record } = await loadReviewDay({ client, facts, goal });
  const key = getReviewKey(toIsoDate(facts.today));
  const afterKey = getAfterKey({ lessonDone, stops });

  if (record?.reviewClaimedAt) {
    const blocks = await client.studySessionBlock.findMany({
      select: { estimatedMinutes: true, id: true, payload: true, sessionId: true, status: true },
      where: { kind: "review", sessionId: record.id },
    });

    const block = blocks.find((row) => readBlockPayload(row).daily);

    if (!block || block.status === "skipped") {
      return null;
    }

    const questions = getBlockItemIds(readBlockPayload(block)).length;
    const status = block.status === "completed" ? "done" : "active";

    return toReviewStop({ afterKey, block, key, review: { questions }, status });
  }

  const review = await buildDailyReview({
    goal,
    items: facts.items,
    timeZone: facts.timeZone,
    today: facts.today,
  });

  const hasLessonAhead = stops.some(
    (stop) => stop.kind === "lesson" && (stop.status === "todo" || stop.status === "active"),
  );

  return (
    review &&
    toReviewStop({
      afterKey,
      block: null,
      key,
      review,
      status: lessonDone || !hasLessonAhead ? "todo" : "later",
    })
  );
}
