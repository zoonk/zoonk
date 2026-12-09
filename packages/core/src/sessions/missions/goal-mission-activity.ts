import "server-only";
import { type Goal, type Sql, type TransactionClient, prisma, sql } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { getBlockFinishDay } from "../../learner/_utils/activity-day";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { addDays } from "../../plans/path/plan-date";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type BlockPayload, isRemedialPractice, readBlockPayload } from "../block-payload";
import { type MissionPick } from "./catalog";

type FinishedBlock = { kind: string; payload: BlockPayload };

/** What the learner finished in a goal on one of their local days, whichever screen they did it on. */
export type DayActivity = {
  blocks: FinishedBlock[];
  calls: number;
  finishedLessonIds: ReadonlySet<string>;
  lessons: number;
  mocks: number;
  pronunciation: number;
  questions: number;
};

type ActivityGoal = Pick<Goal, "id" | "timezone" | "userId">;

const BLOCK_MISSIONS: ReadonlySet<MissionPick["kind"]> = new Set([
  "challenge",
  "essay",
  "practice",
  "review",
  "weakSpot",
  "weeklyChallenge",
]);

const OUTSIDE_MISSIONS: ReadonlySet<MissionPick["kind"]> = new Set([
  "askBuddy",
  "call",
  "pronunciation",
]);

async function loadFinishedBlocks({
  client,
  from,
  goal,
  localDate,
  to,
}: {
  client: TransactionClient;
  from: Date;
  goal: ActivityGoal;
  localDate: Date;
  to: Date;
}): Promise<FinishedBlock[]> {
  const rows = await client.studySessionBlock.findMany({
    select: {
      completedAt: true,
      finishedOn: true,
      id: true,
      kind: true,
      payload: true,
      status: true,
    },
    where: {
      OR: [{ finishedOn: localDate }, { completedAt: { gte: from, lt: to }, finishedOn: null }],
      session: { goalId: goal.id, userId: goal.userId },
      status: "completed",
    },
  });

  return rows
    .filter((block) => getBlockFinishDay({ block, goal })?.getTime() === localDate.getTime())
    .map((block) => ({ kind: block.kind, payload: readBlockPayload(block) }));
}

export async function loadDayActivity({
  client = prisma,
  goal,
  localDate,
  picks,
}: {
  client?: TransactionClient;
  goal: ActivityGoal;
  localDate: Date;
  picks: readonly MissionPick[];
}): Promise<DayActivity> {
  const timeZone = getAnswerTimeZone({ goal });
  const from = getStartOfLocalDay({ localDate, timeZone });
  const to = getStartOfLocalDay({ localDate: addDays(localDate, 1), timeZone });
  const { id: goalId, userId } = goal;
  const kinds = [...new Set(picks.map((pick) => pick.kind))].toSorted();
  const lessonIds = picks.flatMap((pick) => pick.anchor.lessonIds ?? []);

  const countsLessons = kinds.includes("finishChapter") || kinds.includes("somethingNew");

  const [blocks, items, mocks, progress] = await readDatabaseFacts(
    client,
    () =>
      kinds.some((kind) => BLOCK_MISSIONS.has(kind))
        ? loadFinishedBlocks({ client, from, goal, localDate, to })
        : [],
    () =>
      countsLessons
        ? client.planItem.findMany({
            select: { completedAt: true, lessonId: true, status: true },
            where: {
              OR: [{ completedAt: { gte: from, lt: to } }, { lessonId: { in: lessonIds } }],
              kind: { in: [...LEARN_KINDS] },
              plan: { goalId },
            },
          })
        : [],
    () =>
      kinds.includes("mock")
        ? client.mockExam.count({
            where: {
              OR: [
                { finishedAt: { gte: from, lt: to }, status: "finished" },
                { handInClaimedAt: { gte: from, lt: to }, status: "active" },
              ],
              goalId,
              userId,
            },
          })
        : 0,
    () =>
      kinds.some((kind) => OUTSIDE_MISSIONS.has(kind))
        ? queryDayProgress(client, { from, goalId, kinds, to, userId })
        : undefined,
  );

  return {
    blocks,
    calls: progress?.calls ?? 0,
    finishedLessonIds: new Set(
      items.flatMap(({ lessonId, status }) => (lessonId && isWorkFinished(status) ? lessonId : [])),
    ),
    lessons: items.filter(
      ({ completedAt, status }) =>
        status === "done" && completedAt !== null && completedAt >= from && completedAt < to,
    ).length,
    mocks,
    pronunciation: progress?.pronunciation ?? 0,
    questions: progress?.questions ?? 0,
  };
}

function isPractice({ kind, payload }: FinishedBlock): boolean {
  const { checkpoint } = payload;

  return kind === "practice"
    ? !isRemedialPractice(payload)
    : checkpoint?.kind === "weekly" && !checkpoint.mock && !checkpoint.weeklyActivity;
}

function isAreaPractice({ anchor }: MissionPick, { kind, payload }: FinishedBlock): boolean {
  return (
    kind === "practice" &&
    (payload.areaId === anchor.areaId ||
      payload.skillIds.some((skillId) => anchor.skillIds?.includes(skillId)))
  );
}

export function countMissionDone({
  activity,
  pick,
}: {
  activity: DayActivity;
  pick: MissionPick;
}): number {
  const { blocks } = activity;

  switch (pick.kind) {
    case "askBuddy":
      return activity.questions;
    case "call":
      return activity.calls;
    case "challenge":
    case "weeklyChallenge":
      return blocks.filter((block) => block.payload.milestoneReward?.bossWon).length;
    case "essay":
      return blocks.filter((block) => block.kind === "produce").length;
    case "finishChapter":
      return (pick.anchor.lessonIds ?? []).filter((id) => activity.finishedLessonIds.has(id))
        .length;
    case "mock":
      return activity.mocks;
    case "practice":
      return blocks.filter((block) => isPractice(block)).length;
    case "pronunciation":
      return activity.pronunciation;
    case "review":
      return blocks.filter((block) => block.kind === "review").length;
    case "somethingNew":
      return activity.lessons;
    case "weakSpot":
      return blocks.filter((block) => isAreaPractice(pick, block)).length;
    default:
      return pick.kind satisfies never;
  }
}

type DayProgress = { calls: number; pronunciation: number; questions: number };

/** Each goal's missions count only that goal's activity. */
type DayProgressQuery = {
  from: Date;
  goalId: string | null;
  kinds: readonly MissionPick["kind"][];
  to: Date;
  userId: string;
};

async function queryDayProgress(
  client: TransactionClient,
  { from, goalId, kinds: queried, to, userId }: DayProgressQuery,
): Promise<DayProgress | undefined> {
  const kinds = new Set(queried);
  const counted = (kind: MissionPick["kind"], query: Sql) => (kinds.has(kind) ? query : sql`0`);

  const [row] = await client.$queryRaw<DayProgress[]>`
    SELECT
      ${counted(
        "pronunciation",
        sql`(SELECT count(*) FROM learning_events WHERE user_id = ${userId}::uuid
          AND goal_id = ${goalId}::uuid AND lesson_kind = 'pronunciationReview'
          AND ended_at >= ${from} AND ended_at < ${to})`,
      )}::int AS pronunciation,
      ${counted(
        "call",
        sql`(SELECT count(*) FROM language_conversations WHERE user_id = ${userId}::uuid
          AND goal_id = ${goalId}::uuid AND status = 'completed' AND spoken_seconds > 0
          AND ended_at >= ${from} AND ended_at < ${to})`,
      )}::int AS calls,
      ${counted(
        "askBuddy",
        sql`(SELECT count(*) FROM lesson_questions q JOIN lesson_question_threads t ON t.id = q.thread_id
          WHERE t.user_id = ${userId}::uuid AND q.goal_id = ${goalId}::uuid
          AND q.created_at >= ${from} AND q.created_at < ${to})`,
      )}::int AS questions`;

  return row;
}
