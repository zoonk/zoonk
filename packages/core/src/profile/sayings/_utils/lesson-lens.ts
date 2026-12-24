import "server-only";
import { type TransactionClient, and, or, prisma } from "@zoonk/db";
import { lessonGoalsFilter } from "../../../library/sources/goal-material";
import { MAX_SAYINGS } from "../saying-contract";

/** With a company (`organizationId`), only what they said in that goal: the rest was said to Zoonk. */
export async function readLessonPreferences({
  client = prisma,
  goalId,
  organizationId,
  userId,
}: {
  client?: TransactionClient;
  goalId: string | null;
  organizationId?: string | null;
  userId: string;
}) {
  const sayings = await client.orm.public.LearnerSaying.where({ removedAt: null, userId })
    .where((saying) =>
      or(
        ...(organizationId ? [] : [saying.goalId.isNull()]),
        ...(goalId ? [saying.goalId.eq(goalId)] : []),
      ),
    )
    .orderBy([(saying) => saying.updatedAt.desc(), (saying) => saying.id.desc()])
    .limit(MAX_SAYINGS)
    .select("text")
    .include("teachingChanges", (changes) =>
      changes
        .where({ status: "applied", userId })
        .orderBy([(change) => change.decidedAt.desc(), (change) => change.id.desc()])
        .limit(1)
        .select("form"),
    )
    .all();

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

  const goals = await prisma.orm.public.Goal.where(lessonGoalsFilter(goalsOf))
    .where((row) => and(row.status.neq("archived"), row.userId.eq(ownerId)))
    .limit(2)
    .select("id", "organizationId")
    .all();

  const [goal] = goals;

  return readLessonPreferences({
    goalId: goals.length === 1 && goal ? goal.id : null,
    organizationId: goal?.organizationId,
    userId: ownerId,
  });
}
