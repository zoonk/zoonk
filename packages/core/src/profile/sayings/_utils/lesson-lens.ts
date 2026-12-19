import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { lessonGoalsFilter } from "../../../library/sources/goal-material";
import { MAX_SAYINGS_IN_PROMPT } from "../saying-contract";

export async function readLessonPreferences({
  client = prisma,
  goalId,
  userId,
}: {
  client?: TransactionClient;
  goalId: string | null;
  userId: string;
}) {
  const sayings = await client.learnerSaying.findMany({
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: {
      teachingChanges: {
        select: { question: { select: { figure: { select: { form: true } } } }, text: true },
        where: { status: "applied", userId },
      },
      text: true,
    },
    take: MAX_SAYINGS_IN_PROMPT,
    where: { OR: [{ goalId: null }, ...(goalId ? [{ goalId }] : [])], removedAt: null, userId },
  });

  return sayings
    .map(({ teachingChanges, text }) => {
      const accepted = teachingChanges.find((change) => change.text === text);
      return { form: accepted?.question.figure?.form ?? null, text };
    })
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
    select: { id: true },
    take: 2,
    where: { ...lessonGoalsFilter(goalsOf), status: { not: "archived" }, userId: ownerId },
  });

  const goalId = goals.length === 1 ? (goals[0]?.id ?? null) : null;
  return readLessonPreferences({ goalId, userId: ownerId });
}
