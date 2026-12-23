import { type TransactionClient } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../contract";
import { targetsOf } from "./prepare-content-fix";

function keysOf(changes: readonly StoredChange[]): Set<string> {
  return new Set(
    changes.flatMap((change) =>
      targetsOf(change).map(({ id, model, part }) => `${model}:${id}:${part}`),
    ),
  );
}

type LaterFix = { id: string; revertsId: string | null };

/** A fix and the one that took it back leave things as they were, so neither changed anything. */
function withoutTakenBack<Fix extends LaterFix>(fixes: readonly Fix[]): Fix[] {
  const isTakenBack = ({ id }: LaterFix): boolean =>
    fixes.some((fix) => fix.revertsId === id && !isTakenBack(fix));

  return fixes.filter(
    (fix) =>
      !isTakenBack(fix) && !fixes.some((other) => other.id === fix.revertsId && isTakenBack(other)),
  );
}

/**
 * A revert puts back what one fix wrote, so it's stale once another fix has written any of the
 * same targets since; fixes to other fields of those rows leave it valid, and so does one that was
 * taken back too by the time this revert was asked for (`askedAt`).
 */
export async function changedSince(
  tx: TransactionClient,
  {
    askedAt,
    fixId,
    since,
    stored,
  }: { askedAt: Date; fixId: string; since: Date; stored: StoredChange[] },
): Promise<boolean> {
  const targets = keysOf(stored);

  const later = await tx.contentFix.findMany({
    select: { changes: true, decidedAt: true, id: true, revertsId: true },
    where: { decidedAt: { gt: since }, id: { not: fixId }, status: "applied" },
  });

  const [known, newer] = [
    later.filter(({ decidedAt }) => decidedAt && decidedAt < askedAt),
    later.filter(({ decidedAt }) => !decidedAt || decidedAt >= askedAt),
  ];

  return [...withoutTakenBack(known), ...newer].some((fix) =>
    [...keysOf(contentFixChangesSchema.parse(fix.changes))].some((key) => targets.has(key)),
  );
}
