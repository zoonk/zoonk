import "server-only";
import {
  type Goal,
  type Sql,
  type TransactionClient,
  and,
  countRows,
  or,
  param,
  preparedRead,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { HANDED_IN } from "../../exams/mocks/_utils/handed-in-mock";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { MISTAKE_PRACTICE_EVENT } from "../../mistakes/_utils/practice-runs";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { addDays } from "../../plans/path/plan-date";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { type BlockPayload, readBlockPayload } from "../block-payload";
import { type MissionPick } from "./catalog";

type FinishedBlock = { kind: string; payload: BlockPayload };

/** What the learner finished in a goal on one of their local days, whichever screen they did it on. */
export type DayActivity = {
  blocks: FinishedBlock[];
  calls: number;
  finishedLessonIds: ReadonlySet<string>;
  lessons: number;
  /** Mistakes asked again in practice. */
  mistakes: number;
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
  "somethingNew",
  "weakSpot",
]);

const OUTSIDE_MISSIONS: ReadonlySet<MissionPick["kind"]> = new Set([
  "askBuddy",
  "call",
  "practiceMistakes",
  "pronunciation",
]);

const readFinishedBlocks = preparedRead(
  { goalId: param.uuid, localDate: param.day, userId: param.uuid },
  (values) =>
    prisma.orm.public.StudySessionBlock.where((row) =>
      and(
        row.finishedOn.eq(values.localDate),
        row.session.some((session) =>
          and(session.goalId.eq(values.goalId), session.userId.eq(values.userId)),
        ),
        row.status.eq("completed"),
      ),
    )
      .select("id", "kind", "payload")
      .prepared.all(),
);

async function loadFinishedBlocks({
  client,
  goal,
  localDate,
}: {
  client: TransactionClient;
  goal: ActivityGoal;
  localDate: Date;
}): Promise<FinishedBlock[]> {
  const rows = await readFinishedBlocks(
    { goalId: goal.id, localDate, userId: goal.userId },
    client,
  );

  return rows.map((block) => ({ kind: block.kind, payload: readBlockPayload(block) }));
}

const readDayItems = preparedRead(
  { from: param.date, goalId: param.uuid, lessonIds: param.uuids, to: param.date },
  (values) =>
    prisma.orm.public.PlanItem.where((row) =>
      and(
        or(
          and(row.completedAt.gte(values.from), row.completedAt.lt(values.to)),
          row.lessonId.in(values.lessonIds),
        ),
        row.kind.in([...LEARN_KINDS]),
        row.plan.some((plan) => plan.goalId.eq(values.goalId)),
      ),
    )
      .select("completedAt", "lessonId", "status")
      .prepared.all(),
);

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
        ? loadFinishedBlocks({ client, goal, localDate })
        : [],
    () => (countsLessons ? readDayItems({ from, goalId, lessonIds, to }, client) : []),
    () =>
      kinds.includes("mock")
        ? countRows(
            client.orm.public.MockExam.where({ goalId, userId })
              .where(HANDED_IN)
              .where((mock) => and(mock.finishedAt.gte(from), mock.finishedAt.lt(to))),
          )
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
    mistakes: progress?.mistakes ?? 0,
    mocks,
    pronunciation: progress?.pronunciation ?? 0,
    questions: progress?.questions ?? 0,
  };
}

function isPractice({ kind, payload }: FinishedBlock): boolean {
  const { checkpoint } = payload;

  return kind === "practice"
    ? payload.mistakeIds.length === 0
    : checkpoint?.kind === "weekly" && !checkpoint.mock;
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
      return blocks.filter((block) => block.payload.milestoneReward?.bossWon).length;
    case "essay":
      return blocks.filter((block) => block.kind === "produce").length;
    case "practiceMistakes":
      return activity.mistakes;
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
      // A lesson finished after a test can still be marked tested out on the path.
      return (
        activity.lessons ||
        Number(blocks.some(({ kind, payload }) => kind === "learn" && payload.planItemKey))
      );
    case "weakSpot":
      return blocks.filter((block) => isAreaPractice(pick, block)).length;
    default:
      return pick.kind satisfies never;
  }
}

type DayProgress = { calls: number; mistakes: number; pronunciation: number; questions: number };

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

  const [row] = await queryRows(
    sql`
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
        sql`(SELECT count(*) FROM tutor_question_activity
          WHERE user_id = ${userId}::uuid AND goal_id = ${goalId}::uuid
          AND asked_at >= ${from} AND asked_at < ${to})`,
      )}::int AS questions,
      ${counted(
        "practiceMistakes",
        sql`(SELECT coalesce(sum(correct_answers + incorrect_answers), 0) FROM learning_events
          WHERE user_id = ${userId}::uuid AND goal_id = ${goalId}::uuid
          AND lesson_kind = ${MISTAKE_PRACTICE_EVENT.lessonKind}
          AND ended_at >= ${from} AND ended_at < ${to})`,
      )}::int AS mistakes`,
    {
      calls: "pg/int4@1",
      mistakes: "pg/int4@1",
      pronunciation: "pg/int4@1",
      questions: "pg/int4@1",
    },
    client,
  );

  return row;
}
