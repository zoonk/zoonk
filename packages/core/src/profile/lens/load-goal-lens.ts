import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { preferredForms } from "./form-evidence";
import {
  type GoalLensView,
  type LensBasis,
  type LensEntry,
  lensEntriesSchema,
} from "./lens-contract";
import { resolveLessonOrder } from "./lesson-order-rules";

export function sayingsReaching({ goalId, userId }: { goalId: string; userId: string }) {
  return { OR: [{ goalId: null }, { goalId }], removedAt: null, userId };
}

export function readLensEntries(entries: unknown): LensEntry[] {
  return lensEntriesSchema.safeParse(entries).data ?? [];
}

/**
 * What a goal's lessons and buddy change for its learner, for core code that already authorized
 * `userId` for `goalId`. An entry whose saying was removed since the last compile is left out.
 */
export async function loadGoalLens({
  client = prisma,
  goalId,
  userId,
}: {
  client?: TransactionClient;
  goalId: string;
  userId: string;
}): Promise<GoalLensView> {
  const [row, profile] = await Promise.all([
    client.goalLens.findFirst({ where: { goalId, userId } }),
    client.userLearningProfile.findUnique({ select: { memoryEnabled: true }, where: { userId } }),
  ]);

  const stored = readLensEntries(row?.entries);
  const sayingIds = [...stored.map((entry) => entry.sayingId), row?.orderSayingId ?? []].flat();

  const sayings =
    sayingIds.length === 0
      ? []
      : await client.learnerSaying.findMany({
          select: { id: true, text: true },
          where: { ...sayingsReaching({ goalId, userId }), id: { in: sayingIds } },
        });

  const texts = new Map(sayings.map(({ id, text }) => [id, text]));

  const fromSaying = (sayingId: string): LensBasis | null => {
    const text = texts.get(sayingId);
    return text === undefined ? null : { kind: "saying", sayingId, text };
  };

  const entries = stored.flatMap((entry) => {
    const basis = fromSaying(entry.sayingId);
    return basis ? [{ basis, entry }] : [];
  });

  return {
    catalogVersion: row?.catalogVersion ?? null,
    forms: preferredForms({
      forms: entries.flatMap(({ basis, entry }) =>
        entry.facet === "form" ? [{ basis, stance: entry.stance, value: entry.value }] : [],
      ),
      history: row?.formEvidence,
      memoryEnabled: profile?.memoryEnabled ?? true,
    }),
    order: resolveLessonOrder({
      memoryEnabled: profile?.memoryEnabled ?? true,
      row,
      sayingText: row?.orderSayingId ? (texts.get(row.orderSayingId) ?? null) : null,
    }),
    world: entries.flatMap(({ basis, entry }) =>
      entry.facet === "world" ? [{ basis, value: entry.value }] : [],
    ),
  };
}
