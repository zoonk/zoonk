import "server-only";
import { type Filter, type TransactionClient, db, desc } from "@zoonk/db";
import { lessonGoalsFilter } from "../../../library/sources/goal-material";
import { MAX_SAYINGS } from "../saying-contract";

/** With a company (`organizationId`), only what they said in that goal: the rest was said to Zoonk. */
export async function readLessonPreferences({
  client = db,
  goalId,
  organizationId,
  userId,
}: {
  client?: TransactionClient;
  goalId: string | null;
  organizationId?: string | null;
  userId: string;
}) {
  const scopes: Filter<"learnerSayings">[] = [
    ...(organizationId ? [] : [{ goalId: { isNull: true } as const }]),
    ...(goalId ? [{ goalId }] : []),
  ];

  if (scopes.length === 0) {
    return [];
  }

  const sayings = await client.query.learnerSayings.findMany({
    columns: { text: true },
    limit: MAX_SAYINGS,
    orderBy: (row) => [desc(row.updatedAt), desc(row.id)],
    where: { OR: scopes, removedAt: { isNull: true }, userId },
    with: {
      teachingChanges: {
        columns: { form: true },
        limit: 1,
        orderBy: (row) => [desc(row.decidedAt), desc(row.id)],
        where: { status: "applied", userId },
      },
    },
  });

  return sayings
    .map(({ teachingChanges, text }) => ({ form: teachingChanges[0]?.form ?? null, text }))
    .toReversed();
}

export async function loadLessonLens({
  goalsOf,
  ownerId,
}: {
  goalsOf: Parameters<typeof lessonGoalsFilter>[0];
  ownerId: string | null;
}) {
  if (!ownerId) {
    return [];
  }

  const goals = await db.query.goals.findMany({
    columns: { id: true, organizationId: true },
    limit: 2,
    orderBy: { id: "asc" },
    where: { ...lessonGoalsFilter(goalsOf), status: { ne: "archived" }, userId: ownerId },
  });

  const [goal] = goals;

  return readLessonPreferences({
    goalId: goals.length === 1 && goal ? goal.id : null,
    organizationId: goal?.organizationId,
    userId: ownerId,
  });
}
