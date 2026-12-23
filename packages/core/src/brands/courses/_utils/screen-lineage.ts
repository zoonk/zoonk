import "server-only";
import { prisma } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../../../content-fixes/contract";
import { listPlaces } from "../../../content-fixes/handlers/lesson-screens/later-answers";

type AppliedChange = { changes: readonly StoredChange[] };

const VERSIONS_READ = 40;

/** What gave a lesson's screens and its replaced questions new rows, newest first. */
export async function readRowChanges({
  itemIds,
  lessonId,
  organizationId,
}: {
  itemIds: readonly string[];
  lessonId: string;
  organizationId: string;
}): Promise<{ changes: StoredChange[] }[]> {
  const own = { organizationId, status: "applied" } as const;

  const [versions, questions] = await Promise.all([
    prisma.contentFix.findMany({
      orderBy: { decidedAt: "desc" },
      select: { changes: true, decidedAt: true },
      take: VERSIONS_READ,
      where: { ...own, unit: "lesson", unitId: lessonId },
    }),
    prisma.contentFix.findMany({
      orderBy: { decidedAt: "desc" },
      select: { changes: true, decidedAt: true },
      where: { ...own, unit: "item", unitId: { in: [...itemIds] } },
    }),
  ]);

  return [...versions, ...questions].map(({ changes }) => ({
    changes: contentFixChangesSchema.parse(changes),
  }));
}

/** Which row took the place of which, as pairs of the old id and the new one. */
function pairsOf(change: StoredChange): [string, string][] {
  if (change.op === "setScreens") {
    return listPlaces(change).flatMap(({ id }, index): [string, string][] => {
      const next = change.after.screens[index];
      return id && next ? [[id, next.id]] : [];
    });
  }

  if (change.model === "Item" && change.op === "replace") {
    return [[change.id, change.replacementId]];
  }

  return change.model === "Item" && change.op === "restore" ? [[change.retires, change.id]] : [];
}

/**
 * The ids each current screen or question had before a new row took its place, so what someone wrote
 * over an older one still finds it. `applied` are the lesson's applied changes, newest first.
 */
export function readEarlierIds({
  applied,
  ids,
}: {
  applied: readonly AppliedChange[];
  ids: readonly string[];
}): Map<string, string[]> {
  const before = new Map(
    applied
      .toReversed()
      .flatMap(({ changes }) => changes.flatMap((change) => pairsOf(change)))
      .map(([was, is]) => [is, was] as const),
  );

  // A question that came back was there before the one it replaced.
  const listEarlier = (id: string, later: readonly string[]): string[] => {
    const was = before.get(id);

    return was === undefined || later.includes(was)
      ? []
      : [was, ...listEarlier(was, [...later, was])];
  };

  return new Map(ids.map((id) => [id, listEarlier(id, [id])]));
}
