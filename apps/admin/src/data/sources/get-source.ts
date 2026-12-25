import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, eq, matching, tables } from "@zoonk/db";

const SOURCE_EXCERPT_LENGTH = 3000;

type AdminSource = NonNullable<Awaited<ReturnType<typeof getSource>>>;
export type AdminPublicSource = Extract<AdminSource, { visibility: "public" }>;
export type AdminPrivateSource = Extract<AdminSource, { visibility: "private" }>;

/** A private upload is personal data: only its metadata leaves this function. */
export async function getSource(sourceId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [source, publicText, changeNotices, examBlueprints, items, learnerSources] =
    await Promise.all([
      db.query.sources.findFirst({
        columns: { blobUrl: false, extractedText: false },
        where: { id: sourceId },
        with: { owner: { columns: { email: true, id: true, name: true } } },
      }),
      db.query.sources.findFirst({
        columns: { extractedText: true },
        where: { id: sourceId, visibility: "public" },
      }),
      db.$count(tables.sourceChangeNotices, eq(tables.sourceChangeNotices.sourceId, sourceId)),
      db.$count(tables.examBlueprints, eq(tables.examBlueprints.sourceId, sourceId)),
      db.$count(tables.items, eq(tables.items.sourceId, sourceId)),
      db.$count(
        tables.learnerSources,
        matching.learnerSources({ sourceId, ...trackedAnalyticsUserRelationWhere }),
      ),
    ]);

  if (!source) {
    return null;
  }

  const counts = { changeNotices, examBlueprints, items, learnerSources };

  if (source.visibility === "private") {
    return {
      createdAt: source.createdAt,
      fetchedAt: source.fetchedAt,
      id: source.id,
      kind: source.kind,
      language: source.language,
      owner: source.owner,
      totals: counts,
      updatedAt: source.updatedAt,
      visibility: "private" as const,
    };
  }

  return {
    ...source,
    excerpt: publicText?.extractedText?.slice(0, SOURCE_EXCERPT_LENGTH) ?? null,
    textLength: publicText?.extractedText?.length ?? 0,
    totals: counts,
    visibility: "public" as const,
  };
}
