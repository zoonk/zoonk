import "server-only";
import { type Goal, type TransactionClient, sql } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { addDays } from "../../plans/path/plan-date";
import { longTaskSchema } from "../../sessions/block-identity";
import { type TurnState } from "./dated-mocks";
import { DAYS_BETWEEN_ESSAYS, type LongTaskRecord } from "./due-long-task";

async function loadPlanRecords({
  client,
  goalId,
}: {
  client: TransactionClient;
  goalId: string;
}): Promise<LongTaskRecord[]> {
  const { rows } = await client.execute<{ localDate: Date; task: unknown }>(sql`
    SELECT b.payload -> 'longTask' AS task, s.local_date AS "localDate"
    FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
    WHERE s.goal_id = ${goalId}::uuid AND b.payload ? 'longTask'
  `);

  return rows.flatMap(({ localDate, task }) => {
    const { data } = longTaskSchema.safeParse(task);
    return data ? [{ ...data, localDate }] : [];
  });
}

/** An answer they handed in lately, a mock's too, so the plan doesn't ask for one right after it. */
async function loadLastWriting({
  client,
  today,
  userId,
}: {
  client: TransactionClient;
  today: Date;
  userId: string;
}): Promise<LongTaskRecord[]> {
  const last = await client.query.attempts.findFirst({
    columns: { localDate: true },
    orderBy: { answeredAt: "desc" },
    where: {
      RAW: (row) => sql`jsonb_typeof(${row.answer} -> 'writing') = 'object'`,
      // A day more than the gap, since `today` is a label and their day can start before it.
      answeredAt: { gt: addDays(today, -DAYS_BETWEEN_ESSAYS - 1) },
      userId,
    },
  });

  return last ? [{ kind: "essay", lessons: 0, localDate: last.localDate }] : [];
}

/** A dated mock's sitting counts among the goal's mocks, so the plan's own keep their distance. */
function toTurnRecords({
  timeZone,
  turns,
}: {
  timeZone: string;
  turns: readonly TurnState[];
}): LongTaskRecord[] {
  return turns.flatMap(({ afterLessons, startedAt }) =>
    afterLessons !== undefined && startedAt
      ? [
          {
            kind: "mock" as const,
            lessons: afterLessons,
            localDate: getDateInTimeZone({ date: startedAt, timeZone }),
          },
        ]
      : [],
  );
}

/** The long tasks that came before now, which the next one keeps its distance from. */
export async function loadLongTaskRecords({
  asksForWriting,
  client,
  goal,
  timeZone,
  today,
  turns,
}: {
  /** The plan asks for written answers on its own now, so the learner's last one counts too. */
  asksForWriting: boolean;
  client: TransactionClient;
  goal: Pick<Goal, "id" | "userId">;
  timeZone: string;
  today: Date;
  turns: readonly TurnState[];
}): Promise<LongTaskRecord[]> {
  const [planned, lastWriting] = await Promise.all([
    loadPlanRecords({ client, goalId: goal.id }),
    asksForWriting ? loadLastWriting({ client, today, userId: goal.userId }) : [],
  ]);

  return [...planned, ...lastWriting, ...toTurnRecords({ timeZone, turns })];
}
