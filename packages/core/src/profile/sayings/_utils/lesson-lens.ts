import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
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
  const sayings = await client.learnerSaying.findMany({
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: {
      teachingChanges: {
        orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
        select: { form: true },
        take: 1,
        where: { status: "applied", userId },
      },
      text: true,
    },
    take: MAX_SAYINGS,
    where: {
      OR: [...(organizationId ? [] : [{ goalId: null }]), ...(goalId ? [{ goalId }] : [])],
      removedAt: null,
      userId,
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

  const goals = await prisma.goal.findMany({
    select: { id: true, organizationId: true },
    take: 2,
    where: { ...lessonGoalsFilter(goalsOf), status: { not: "archived" }, userId: ownerId },
  });

  const [goal] = goals;

  return readLessonPreferences({
    goalId: goals.length === 1 && goal ? goal.id : null,
    organizationId: goal?.organizationId,
    userId: ownerId,
  });
}
