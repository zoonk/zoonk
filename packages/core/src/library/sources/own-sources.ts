import "server-only";
import {
  type Filter,
  type LearnerSourceOrigin,
  type TransactionClient,
  and,
  executeSql,
  or,
  prisma,
  related,
  sql,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

type OwnSources = {
  /** The sources the sent ids name now, in the order sent, each once. */
  resolved: string[];
  /** The sent ids that name none of the learner's sources. */
  unresolved: string[];
};

function toCurrentIds(
  sources: { id: string; redirectedFrom: { fromId: string }[] }[],
): Map<string, string> {
  return new Map(
    sources.flatMap((source) => [
      [source.id, source.id] as const,
      ...source.redirectedFrom.map((redirect) => [redirect.fromId, source.id] as const),
    ]),
  );
}

/** The learner's sources that exist where they're asking: a company's site has only what it was given. */
export function givenTo(organizationId?: string | null): Filter<"LearnerSource"> {
  return (link, { fns }) =>
    organizationId
      ? fns.raw`${organizationId}::uuid = ANY(${link.organizationIds})`.returns("pg/bool@1")
      : and();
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
  return executeSql(
    sql`
    UPDATE learner_sources SET organization_ids = organization_ids || ${organizationId}::uuid
    WHERE NOT ${organizationId}::uuid = ANY(organization_ids)
      AND source_id = ANY(${sourceIds}::uuid[]) AND user_id = ${userId}::uuid`,
    tx,
  );
}

/**
 * Internal: `userId` must come from the session. An id names one of the learner's own sources, or
 * the shared copy their upload was merged into; another learner's merged upload names nothing. With
 * a company, only what they gave that company's page.
 */
export async function findOwnSources({
  db = prisma,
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
      : await db.orm.public.LearnerSource.where(givenTo(organizationId))
          .where((link) =>
            and(
              or(
                link.sourceId.in(ids),
                link.source.some((source) =>
                  source.redirectedFrom.some((redirect) =>
                    and(redirect.fromId.in(ids), redirect.userId.eq(userId)),
                  ),
                ),
              ),
              link.userId.eq(userId),
              ...(origin ? [link.origin.eq(origin)] : []),
            ),
          )
          .select("id")
          .include("source", (source) =>
            source
              .select("id")
              .include("redirectedFrom", (redirectedFrom) =>
                redirectedFrom
                  .where((entry) => and(entry.fromId.in(ids), entry.userId.eq(userId)))
                  .select("fromId"),
              ),
          )
          .all();

  const current = toCurrentIds(links.map((link) => related(link.source)));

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
      : await prisma.orm.public.SourceRedirect.where((row) => row.fromId.in([...sourceIds]))
          .select("fromId", "toId")
          .all();

  const moved = new Map(redirects.map((redirect) => [redirect.fromId, redirect.toId]));

  return [...new Set(sourceIds.map((id) => moved.get(id) ?? id))];
}
