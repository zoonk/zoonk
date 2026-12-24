import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  type Filter,
  type LibraryVisibility,
  type SourceKind,
  count,
  db,
  desc,
  inArray,
  matching,
  tables,
} from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { redactSourceTitle } from "./_utils/source-title";

/** A private upload's title can be personal data, so it's never searchable. */
function buildSourceWhere({
  kind,
  search,
  visibility,
}: {
  kind?: SourceKind;
  search?: string;
  visibility?: LibraryVisibility;
}) {
  return {
    ...(kind && { kind }),
    ...(visibility && { visibility }),
    ...(search && {
      AND: [{ title: { ilike: `%${escapeLike(search)}%` }, visibility: "public" as const }],
    }),
  } satisfies Filter<"sources">;
}

/** A relation `totals` would count every source's rows, not only the page's. */
async function countSourceRows(sourceIds: string[]) {
  const [examBlueprints, learnerSources] = await Promise.all([
    db
      .select({ sourceId: tables.examBlueprints.sourceId, total: count() })
      .from(tables.examBlueprints)
      .where(inArray(tables.examBlueprints.sourceId, sourceIds))
      .groupBy(tables.examBlueprints.sourceId),
    db
      .select({ sourceId: tables.learnerSources.sourceId, total: count() })
      .from(tables.learnerSources)
      .where(
        matching.learnerSources({
          sourceId: { in: sourceIds },
          ...trackedAnalyticsUserRelationWhere,
        }),
      )
      .groupBy(tables.learnerSources.sourceId),
  ]);

  const examsBySource = new Map(examBlueprints.map((row) => [row.sourceId, row.total]));
  const learnersBySource = new Map(learnerSources.map((row) => [row.sourceId, row.total]));

  return (sourceId: string) => ({
    examBlueprints: examsBySource.get(sourceId) ?? 0,
    learnerSources: learnersBySource.get(sourceId) ?? 0,
  });
}

async function cachedListSources(
  limit: number,
  offset: number,
  kind?: SourceKind,
  visibility?: LibraryVisibility,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = buildSourceWhere({ kind, search, visibility });

  const [sources, total] = await Promise.all([
    db.query.sources.findMany({
      columns: { blobUrl: false, extractedText: false, reusePolicy: false, structure: false },
      limit,
      offset,
      orderBy: (row) => [desc(row.fetchedAt), desc(row.id)],
      where,
    }),
    db.$count(tables.sources, matchingAny(matching.sources, where)),
  ]);

  const counts = await countSourceRows(sources.map((source) => source.id));

  return {
    sources: sources.map((source) => redactSourceTitle({ ...source, totals: counts(source.id) })),
    total,
  };
}

export type ListedSource = Awaited<ReturnType<typeof listSources>>["sources"][number];

export async function listSources({
  kind,
  limit,
  offset,
  search,
  visibility,
}: {
  kind?: SourceKind;
  limit: number;
  offset: number;
  search?: string;
  visibility?: LibraryVisibility;
}) {
  return cachedListSources(limit, offset, kind, visibility, search);
}
