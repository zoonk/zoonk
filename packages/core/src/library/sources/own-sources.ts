import "server-only";
import {
  type Filter,
  type LearnerSourceOrigin,
  type TransactionClient,
  db,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

type OwnSources = {
  /** The sources the sent ids name now, in the order sent, each once. */
  resolved: string[];
  /** The sent ids that name none of the learner's sources. */
  unresolved: string[];
};

function toCurrentIds(
  links: { source: { id: string; redirectedFrom: { fromId: string }[] } }[],
): Map<string, string> {
  return new Map(
    links.flatMap(({ source }) => [
      [source.id, source.id] as const,
      ...source.redirectedFrom.map((redirect) => [redirect.fromId, source.id] as const),
    ]),
  );
}

/** The learner's sources that exist where they're asking: a company's site has only what it was given. */
export function givenTo(organizationId?: string | null) {
  return (
    organizationId ? { organizationIds: { arrayContains: [organizationId] } } : {}
  ) satisfies Filter<"learnerSources">;
}

/**
 * Internal: the learner gave these sources, already their own, to this company's page too. Its site
 * then finds them, whichever site they were first sent to.
 */
export async function giveSources(
  tx: TransactionClient,
  {
    organizationId,
    sourceIds,
    userId,
  }: { organizationId: string; sourceIds: readonly string[]; userId: string },
): Promise<number> {
  const { rowCount } = await tx
    .update(tables.learnerSources)
    .set({
      organizationIds: sql`array_append(${tables.learnerSources.organizationIds}, ${organizationId})`,
    })
    .where(
      matching.learnerSources({
        NOT: { organizationIds: { arrayContains: [organizationId] } },
        sourceId: { in: [...sourceIds] },
        userId,
      }),
    );

  return rowCount ?? 0;
}

/**
 * Internal: `userId` must come from the session. An id names one of the learner's own sources, or
 * the shared copy their upload was merged into; another learner's merged upload names nothing. With
 * a company, only what they gave that company's page.
 */
export async function findOwnSources({
  db: client = db,
  organizationId,
  origin,
  sourceIds,
  userId,
}: {
  db?: TransactionClient;
  organizationId?: string | null;
  origin?: LearnerSourceOrigin;
  sourceIds: readonly string[];
  userId: string;
}): Promise<OwnSources> {
  const sent = [...new Set(sourceIds)];
  const ids = sent.filter((id) => isUuid(id));

  const links =
    ids.length === 0
      ? []
      : await client.query.learnerSources.findMany({
          columns: {},
          where: {
            OR: [
              { sourceId: { in: [...ids] } },
              { source: { redirectedFrom: { fromId: { in: [...ids] }, userId } } },
            ],
            ...givenTo(organizationId),
            ...(origin !== undefined && { origin }),
            userId,
          },
          with: {
            source: {
              columns: { id: true },
              with: {
                redirectedFrom: {
                  columns: { fromId: true },
                  where: { fromId: { in: [...ids] }, userId },
                },
              },
            },
          },
        });

  const current = toCurrentIds(links);

  return {
    resolved: [...new Set(sent.flatMap((id) => current.get(id) ?? []))],
    unresolved: sent.filter((id) => !current.has(id)),
  };
}

/**
 * Internal: the ids were authorized when a run was handed them. A merged upload reads as the shared
 * copy it became, so a run that started before the merge still finds it.
 */
export async function followSourceRedirects(sourceIds: readonly string[]): Promise<string[]> {
  const redirects =
    sourceIds.length === 0
      ? []
      : await db.query.sourceRedirects.findMany({
          columns: { fromId: true, toId: true },
          where: { fromId: { in: [...sourceIds] } },
        });

  const moved = new Map(redirects.map((redirect) => [redirect.fromId, redirect.toId]));

  return [...new Set(sourceIds.map((id) => moved.get(id) ?? id))];
}
