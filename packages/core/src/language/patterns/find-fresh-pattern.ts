import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const FRESH_DAYS = 7;

/**
 * A pattern belongs to the goal that noticed it; once that goal is paused, finished or removed,
 * another goal of its language may offer it.
 */
function offeredToGoal(goalId: string) {
  return { OR: [{ goalId }, { goalId: null }, { goal: { status: { not: "active" as const } } }] };
}

function findFreshPatternRow({
  goalId,
  language,
  mistakeIds,
  now = new Date(),
  organizationId,
  userId,
}: {
  goalId?: string;
  language: string;
  mistakeIds?: readonly string[];
  now?: Date;
  /** The company whose goal it is: its goals alone offer what they noticed. */
  organizationId?: string | null;
  userId: string;
}) {
  return prisma.mistakePattern.findFirst({
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, title: true },
    where: {
      createdAt: { gte: new Date(now.getTime() - FRESH_DAYS * MS_PER_DAY) },
      dismissedAt: null,
      ...(goalId ? offeredToGoal(goalId) : {}),
      ...(organizationId && { goal: { organizationId } }),
      language,
      practicedAt: null,
      userId,
      ...(mistakeIds ? { mistakeIds: { hasSome: [...mistakeIds] } } : {}),
    },
  });
}

type PatternQuery = Parameters<typeof findFreshPatternRow>[0];

export async function findFreshMistakePattern(input: PatternQuery) {
  const pattern = await findFreshPatternRow(input);
  return pattern ? { id: pattern.id, kind: pattern.kind, title: pattern.title } : null;
}
