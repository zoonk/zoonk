import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { type LibraryVisibility, type SourceKind, countRows, likePattern, prisma } from "@zoonk/db";
import { redactSourceTitle } from "./_utils/source-title";

/** A private upload's title can be personal data, so it's never searchable. */
function matchingSources({
  kind,
  search,
  visibility,
}: {
  kind?: SourceKind;
  search?: string;
  visibility?: LibraryVisibility;
}) {
  return prisma.orm.public.Source.with((sources) => kind !== undefined && sources.where({ kind }))
    .with((sources) => visibility !== undefined && sources.where({ visibility }))
    .with(
      (sources) =>
        search &&
        sources
          .where({ visibility: "public" })
          .where((source) => source.title.ilike(likePattern.contains(search))),
    );
}

/** Counted for the page's sources in one query each. */
async function countSourceRows(sourceIds: string[]) {
  const [examBlueprints, learnerSources] = await Promise.all([
    prisma.orm.public.ExamBlueprint.where((exam) => exam.sourceId.in(sourceIds))
      .groupBy("sourceId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.LearnerSource.where((row) => row.sourceId.in(sourceIds))
      .where(trackedAnalyticsUserRelationWhere)
      .groupBy("sourceId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
  ]);

  const examsBySource = new Map(examBlueprints.map((row) => [row.sourceId, row.count]));
  const learnersBySource = new Map(learnerSources.map((row) => [row.sourceId, row.count]));

  return (sourceId: string) => ({
    examBlueprints: examsBySource.get(sourceId) ?? 0,
    learnerSources: learnersBySource.get(sourceId) ?? 0,
  });
}

const cachedListSources = cacheAdminData(
  async (
    limit: number,
    offset: number,
    kind?: SourceKind,
    visibility?: LibraryVisibility,
    search?: string,
  ) => {
    const matching = matchingSources({ kind, search, visibility });

    const [sources, total] = await Promise.all([
      matching
        .orderBy([(source) => source.fetchedAt.desc(), (source) => source.id.desc()])
        .offset(offset)
        .limit(limit)
        .select(
          "fetchedAt",
          "id",
          "kind",
          "language",
          "publisher",
          "title",
          "validUntil",
          "visibility",
        )
        .all(),
      countRows(matching),
    ]);

    const counts = await countSourceRows(sources.map((source) => source.id));

    return {
      sources: sources.map((source) => redactSourceTitle({ ...source, _count: counts(source.id) })),
      total,
    };
  },
);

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
