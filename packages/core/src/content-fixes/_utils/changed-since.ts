import { type TransactionClient, matching, tables } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../contract";
import { type FixScope } from "./fix-scope";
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
  const reverts = Map.groupBy(fixes, ({ revertsId }) => revertsId);
  const takenBack = new Map<string, boolean>();

  const isTakenBack = ({ id }: LaterFix): boolean => {
    const known = takenBack.get(id);

    if (known !== undefined) {
      return known;
    }

    const is = (reverts.get(id) ?? []).some((fix) => !isTakenBack(fix));
    takenBack.set(id, is);
    return is;
  };

  const gone = new Set(fixes.flatMap((fix) => (isTakenBack(fix) ? [fix.id] : [])));
  return fixes.filter(({ id, revertsId }) => !gone.has(id) && !(revertsId && gone.has(revertsId)));
}

/**
 * The rows whose fixes can write what a company's fix wrote: what it names, and every lesson that
 * asks one of its questions. A fix has one unit, so the rest of the company's history isn't read.
 */
async function findUnitIds(
  tx: TransactionClient,
  { stored, unitId }: { stored: readonly StoredChange[]; unitId: string },
): Promise<string[]> {
  const targets = stored.flatMap((change) => targetsOf(change));
  const itemIds = targets.flatMap(({ id, model }) => (model === "Item" ? [id] : []));

  const asking = await tx
    .selectDistinct({ lessonId: tables.steps.lessonId })
    .from(tables.steps)
    .where(matching.steps({ itemId: { in: [...itemIds] } }));

  return [
    ...new Set([unitId, ...targets.map(({ id }) => id), ...asking.map(({ lessonId }) => lessonId)]),
  ];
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
    scope,
    since,
    stored,
    unitId,
  }: {
    askedAt: Date;
    fixId: string;
    scope: FixScope;
    since: Date;
    stored: StoredChange[];
    unitId: string;
  },
): Promise<boolean> {
  const targets = keysOf(stored);

  const later = await tx.query.contentFixes.findMany({
    columns: { changes: true, decidedAt: true, id: true, revertsId: true },
    where: {
      decidedAt: { gt: since },
      id: { ne: fixId },
      status: "applied",
      ...(scope.kind === "company" && {
        unitId: { in: await findUnitIds(tx, { stored, unitId }) },
      }),
    },
  });

  const [known, newer] = [
    later.filter(({ decidedAt }) => decidedAt && decidedAt < askedAt),
    later.filter(({ decidedAt }) => !decidedAt || decidedAt >= askedAt),
  ];

  return [...withoutTakenBack(known), ...newer].some((fix) =>
    [...keysOf(contentFixChangesSchema.parse(fix.changes))].some((key) => targets.has(key)),
  );
}
