import "server-only";
import { type Goal, db } from "@zoonk/db";
import { buildDailyReview } from "./daily-review";
import { loadPathAgenda } from "./goal-agenda";
import { type PathFacts, type ReadBlueprint } from "./path-facts";
import { type StopBlockPlan } from "./stop-block-plan";
import { planReviewBlock, planStopBlock } from "./stop-blocks";
import { type StopTarget } from "./stop-target";

export type Startable = Exclude<StopTarget, { kind: "changed" }>;

function isUnderWay(target: Exclude<Startable, { kind: "mistakes" | "review" }>): boolean {
  switch (target.kind) {
    case "longTask":
      return target.longTask.active !== null;
    case "turn":
      return Boolean(target.turn.blockId);
    case "easyRound":
    case "path":
    case "returning":
      return target.active !== null;
    default:
      return target satisfies never;
  }
}

export function startDay(input: {
  facts: PathFacts;
  goal: Goal;
  now: Date;
  readBlueprint: ReadBlueprint;
}) {
  const day: {
    agenda?: ReturnType<typeof loadPathAgenda>;
    review?: ReturnType<typeof buildDailyReview>;
  } = {};

  function readReview() {
    day.review ??= buildDailyReview(input);
    return day.review;
  }

  function readAgenda() {
    day.agenda ??= loadPathAgenda({ ...input, client: db, readReview });
    return day.agenda;
  }

  return { ...input, readAgenda, readReview };
}

/** A stop that already has its block goes on with it, so nothing is built for it again. */
export async function planTarget({
  afterWriting,
  day,
  target,
}: {
  afterWriting: boolean;
  day: ReturnType<typeof startDay>;
  target: Startable;
}): Promise<StopBlockPlan | "resume"> {
  // The day's mistakes are picked under the lock, where their run under way is found too.
  if (target.kind === "mistakes") {
    return "resume";
  }

  if (target.kind !== "review") {
    return isUnderWay(target) ? "resume" : planStopBlock({ ...day, afterWriting, target });
  }

  const next = await day.readAgenda();
  const review = next.status === "study" ? next.review : null;

  if (review?.status === "active") {
    return "resume";
  }

  return review?.status === "todo"
    ? planReviewBlock({ review: await day.readReview(), userId: day.goal.userId })
    : { status: "gone" };
}
